import { shouldConsumeImageQuota } from "@/lib/billing/demo-quota";
import { assertToolCallable, IMAGE_QUOTAS } from "@/lib/billing/plan-access";
import { planName } from "@/lib/catalog";
import { generateOpenAIImage, isImageProviderConfigured } from "@/lib/media/openai-image";
import {
  isSafeCreationImagePath,
  signCreationImageUrl,
  uploadCreationImage,
} from "@/lib/media/image-storage";
import { serializePlvContent } from "@/lib/plv/content";
import { resolvePlvFormat } from "@/lib/plv/formats";
import { buildDefaultPlvLayout, layoutWithoutLogo } from "@/lib/plv/layout";
import { buildPlvBackgroundPrompt } from "@/lib/plv/prompt";
import {
  decodePngOrJpegBase64,
  parsePlvFields,
  parsePlvLayoutPatch,
} from "@/lib/plv/validate";
import { accountContext } from "@/lib/server/account-source";
import {
  EMAIL_UNVERIFIED_ERROR,
  isEmailVerifiedForPaidAction,
} from "@/lib/server/email-verified";
import {
  loadEstablishmentForUser,
  parseEstablishmentId,
} from "@/lib/server/establishment-context";
import { gateOrgGeneration } from "@/lib/server/org-generation-gate";
import {
  assertPlvBackgroundAllowed,
  createRequestGuard,
  isRequestGuardUnavailable,
  PLV_BACKGROUND_EVENT,
  readIdempotencyKey,
} from "@/lib/server/request-guard";
import {
  addCreation,
  assertImageQuota,
  incrementImageUsage,
  localImageUsed,
  publicUser,
} from "@/lib/server/store";
import { attachRecordRpcScope } from "@/lib/server/record-generation-args";
import { callRecordRpc } from "@/lib/server/record-generation-call";
import { classifyRecordRpcError } from "@/lib/server/record-rpc-error";
import {
  demoPersistSkipReason,
  saveDemoCreationLocal,
  saveDemoCreationSupabase,
} from "@/lib/server/save-demo-creation";
import { createSupabaseAdminClient } from "@/lib/server/supabase-admin";
import { ensureSupabaseAccount } from "@/lib/supabase/ensure-account";
import { NextResponse } from "next/server";

const TOOL = "plv";

function toolGateMessage(reason: "unknown" | "plan" | "not_operational", minPlan?: string) {
  if (reason === "not_operational") {
    return "Cet outil n'est pas encore opérationnel. Aucune génération ni quota n'a été consommé.";
  }
  if (reason === "unknown") return "Outil inconnu.";
  if (minPlan === "business") return "Cet outil est inclus à partir de l'offre Business.";
  if (minPlan === "pro") return "Cet outil est inclus à partir de l'offre Pro.";
  if (minPlan === "premium") return "Cet outil est inclus à partir de l'offre Premium.";
  return "Cet outil n'est pas inclus dans votre offre.";
}

function imageQuotaMessage(limit: number, plan: "free" | "premium" | "pro" | "business") {
  if (limit <= 0) {
    return `Les images ne sont pas incluses dans l'offre ${planName(plan)}.`;
  }
  return `Vous avez utilisé vos ${limit} images de l'offre ${planName(plan)} ce mois-ci.`;
}

function recordImageErrorResponse(
  error: { message?: string; code?: string },
  options: { limit: number; plan: "free" | "premium" | "pro" | "business" },
) {
  const text = (error.message ?? "").toLowerCase();
  const code = (error.code ?? "").toLowerCase();
  console.error("plv_record_image_creation_failed", code || "no_code", text.slice(0, 180));

  if (text.includes("monthly image quota") || text.includes("image quota not available")) {
    return NextResponse.json(
      { error: imageQuotaMessage(options.limit, options.plan) },
      { status: 403 },
    );
  }
  if (text.includes("plan does not include")) {
    return NextResponse.json({ error: toolGateMessage("plan", "premium") }, { status: 403 });
  }
  if (text.includes("unknown tool")) {
    return NextResponse.json(
      { error: "L'outil PLV n'est pas reconnu par la base. Vérifiez sync-plan-access-v2 sur Preview." },
      { status: 400 },
    );
  }
  if (code === "pgrst202" || code === "pgrst203" || text.includes("could not find the function")) {
    return NextResponse.json(
      {
        error:
          "La fonction d'enregistrement image est introuvable. Appliquez create-image-rpc-preview.sql sur Preview.",
      },
      { status: 503 },
    );
  }
  const classified = classifyRecordRpcError(
    error,
    "L'affiche n'a pas pu être enregistrée. Aucun crédit image n'a été validé.",
  );
  return NextResponse.json(
    { error: classified.error, code: classified.code },
    { status: classified.status },
  );
}

async function gateUser(action: "background" | "save") {
  const context = await accountContext();
  if (context.kind === "none") {
    return { error: NextResponse.json({ error: "Connectez-vous pour créer une affiche." }, { status: 401 }) };
  }

  // Backgrounds do not debit image credits — only plan/tool access + soft cost-event cap.
  // Saves debit one image credit and must respect monthly IMAGE_QUOTAS.
  const requiresImageCredit = action === "save";

  if (context.kind === "supabase") {
    const loaded = await ensureSupabaseAccount(context.supabase, context.authUser);
    if ("error" in loaded) {
      return { error: NextResponse.json({ error: loaded.error }, { status: loaded.status }) };
    }
    const account = loaded.account;
    if (!isEmailVerifiedForPaidAction(account)) {
      return {
        error: NextResponse.json({ error: EMAIL_UNVERIFIED_ERROR }, { status: 403 }),
      };
    }
    const admin = account.isAdmin === true;
    if (!admin) {
      const gate = assertToolCallable(account.plan, TOOL);
      if (!gate.ok) {
        return {
          error: NextResponse.json(
            { error: toolGateMessage(gate.reason, gate.access?.minPlan ?? "premium") },
            { status: gate.reason === "not_operational" ? 503 : 403 },
          ),
        };
      }
    }
    const imageLimit = account.quotas?.images.limit ?? IMAGE_QUOTAS[account.plan];
    const imageUsed = account.quotas?.images.used ?? 0;
    if (requiresImageCredit && shouldConsumeImageQuota() && imageUsed >= imageLimit) {
      return {
        error: NextResponse.json(
          { error: imageQuotaMessage(imageLimit, account.plan) },
          { status: 403 },
        ),
      };
    }
    return {
      context,
      account,
      userId: context.authUser.id,
      imageLimit,
      imageUsed,
      mode: "supabase" as const,
    };
  }

  const gate = assertToolCallable(context.localUser.plan, TOOL);
  if (!gate.ok) {
    return {
      error: NextResponse.json(
        { error: toolGateMessage(gate.reason, gate.access?.minPlan ?? "premium") },
        { status: gate.reason === "not_operational" ? 503 : 403 },
      ),
    };
  }
  if (requiresImageCredit && shouldConsumeImageQuota()) {
    const quota = assertImageQuota(context.localUser.id);
    if ("error" in quota && quota.error) {
      return { error: NextResponse.json({ error: quota.error }, { status: 403 }) };
    }
  }
  return {
    context,
    userId: context.localUser.id,
    mode: "local" as const,
  };
}

/**
 * PLV API:
 * - action=background: AI background only (no text). No image quota debit.
 *   Soft cap: 5 successful backgrounds / user / 60 minutes (api_cost_events).
 * - action=save: upload composed poster + debit 1 image via record_image_creation.
 */
export async function POST(request: Request) {
  let lockKey: string | null = null;
  let guard: ReturnType<typeof createRequestGuard> | null = null;
  let idemKey: string | null = null;
  try {
    const body = await request.json().catch(() => null);
    const action = typeof body?.action === "string" ? body.action.trim() : "";
    const gated = await gateUser(action === "save" ? "save" : "background");
    if ("error" in gated && gated.error) return gated.error;
    if (action !== "background" && action !== "save") {
      return NextResponse.json(
        { error: "Action invalide. Utilisez background ou save." },
        { status: 400 },
      );
    }

    const userId = gated.userId!;
    guard = createRequestGuard({
      userId,
      supabase: gated.mode === "supabase" ? gated.context.supabase : null,
    });
    lockKey = `plv:${action}`;
    idemKey = readIdempotencyKey(request);

    if (idemKey) {
      const begun = await guard.beginIdempotent(idemKey, `plv:${action}`);
      if (begun.state === "in_progress") {
        return NextResponse.json(
          { error: "Une opération PLV est déjà en cours. Attendez la fin avant de relancer." },
          { status: 429 },
        );
      }
      if (begun.state === "done") {
        return NextResponse.json(begun.responseBody, { status: begun.responseStatus });
      }
    }

    const locked = await guard.acquireLock(lockKey);
    if (!locked) {
      if (idemKey) await guard.failIdempotent(idemKey);
      return NextResponse.json(
        { error: "Une opération PLV est déjà en cours. Attendez la fin avant de relancer." },
        { status: 429 },
      );
    }

    const allowed = await guard.claimRateLimit(`plv:${action}`, 8, 60);
    if (!allowed) {
      if (idemKey) await guard.failIdempotent(idemKey);
      return NextResponse.json(
        { error: "Limite de 8 requêtes image par minute atteinte. Patientez un peu." },
        { status: 429 },
      );
    }

    if (action === "background") {
      if (!isImageProviderConfigured()) {
        if (idemKey) await guard.failIdempotent(idemKey);
        return NextResponse.json(
          { error: "Aucun fournisseur d'images n'est configuré. Aucun quota n'a été consommé." },
          { status: 503 },
        );
      }

      const cap = await assertPlvBackgroundAllowed(guard);
      if (!cap.ok) {
        if (idemKey) await guard.failIdempotent(idemKey);
        return NextResponse.json({ error: cap.error }, { status: 429 });
      }

      let fields = parsePlvFields(body?.fields);
      if (!fields) {
        if (idemKey) await guard.failIdempotent(idemKey);
        return NextResponse.json(
          {
            error:
              "Complétez le support, le format, le style, les couleurs et au moins un produit ou texte publicitaire.",
          },
          { status: 400 },
        );
      }
      if (gated.mode === "supabase" && gated.account) {
        const adminClient = createSupabaseAdminClient();
        let establishmentRole: import("@/lib/org/limits").OrgRole | null | undefined;
        if (adminClient) {
          const loadedEst = await loadEstablishmentForUser(
            adminClient,
            userId,
            parseEstablishmentId(body),
          );
          if (!loadedEst.ok) {
            if (idemKey) await guard.failIdempotent(idemKey);
            return NextResponse.json({ error: loadedEst.error }, { status: loadedEst.status });
          }
          establishmentRole = loadedEst.role;
          if (loadedEst.establishment) {
            fields = {
              ...fields,
              storeName: fields.storeName || loadedEst.establishment.name,
              companyName: fields.companyName || loadedEst.establishment.name,
              primaryColor: fields.primaryColor || loadedEst.establishment.brandPrimary,
              secondaryColor: fields.secondaryColor || loadedEst.establishment.brandSecondary,
            };
          }
        }
        const orgGate = await gateOrgGeneration({
          adminClient,
          userId,
          account: gated.account,
          establishmentRole,
        });
        if (!orgGate.ok) {
          if (idemKey) await guard.failIdempotent(idemKey);
          return NextResponse.json({ error: orgGate.error }, { status: orgGate.status });
        }
      }
      const format = resolvePlvFormat(fields.format)!;
      const layout = buildDefaultPlvLayout(fields);
      const prompt = buildPlvBackgroundPrompt(fields);
      const generated = await generateOpenAIImage({ prompt, size: format.openaiSize });
      if (!generated.ok) {
        if (idemKey) await guard.failIdempotent(idemKey);
        return NextResponse.json({ error: generated.error }, { status: generated.status });
      }

      if (gated.mode === "supabase") {
        const uploaded = await uploadCreationImage({
          userId,
          bytes: generated.bytes,
          mime: generated.mime,
          prefix: "plv-bg",
        });
        if (!uploaded.ok) {
          if (idemKey) await guard.failIdempotent(idemKey);
          return NextResponse.json(
            { error: `${uploaded.error} Aucun quota n'a été consommé.` },
            { status: 503 },
          );
        }
        await guard.recordCostEvent(PLV_BACKGROUND_EVENT);
        const backgroundUrl = await signCreationImageUrl(gated.context.supabase, uploaded.path, {
          ownerUserId: userId,
        });
        const payload = {
          kind: "plv-background" as const,
          backgroundPath: uploaded.path,
          backgroundUrl,
          layout,
          format: format.label,
          width: format.exportWidth,
          height: format.exportHeight,
          debited: false as const,
        };
        if (idemKey) await guard.completeIdempotent(idemKey, 200, payload);
        return NextResponse.json(payload);
      }

      const dataUrl = `data:${generated.mime};base64,${generated.bytes.toString("base64")}`;
      await guard.recordCostEvent(PLV_BACKGROUND_EVENT);
      const payload = {
        kind: "plv-background" as const,
        backgroundPath: null,
        backgroundUrl: dataUrl,
        layout,
        format: format.label,
        width: format.exportWidth,
        height: format.exportHeight,
        debited: false as const,
      };
      if (idemKey) await guard.completeIdempotent(idemKey, 200, payload);
      return NextResponse.json(payload);
    }

    // action === "save"
    let fields = parsePlvFields(body?.fields);
    if (!fields) {
      if (idemKey) await guard.failIdempotent(idemKey);
      return NextResponse.json({ error: "Champs affiche invalides." }, { status: 400 });
    }
    let establishmentId: string | null = parseEstablishmentId(body);
    let organizationId: string | null = null;
    if (gated.mode === "supabase" && gated.account) {
      const adminClient = createSupabaseAdminClient();
      let establishmentRole: import("@/lib/org/limits").OrgRole | null | undefined;
      if (adminClient) {
        const loadedEst = await loadEstablishmentForUser(adminClient, userId, establishmentId);
        if (!loadedEst.ok) {
          if (idemKey) await guard.failIdempotent(idemKey);
          return NextResponse.json({ error: loadedEst.error }, { status: loadedEst.status });
        }
        establishmentRole = loadedEst.role;
        establishmentId = loadedEst.establishment?.id ?? null;
        if (loadedEst.establishment) {
          fields = {
            ...fields,
            storeName: fields.storeName || loadedEst.establishment.name,
            companyName: fields.companyName || loadedEst.establishment.name,
            primaryColor: fields.primaryColor || loadedEst.establishment.brandPrimary,
            secondaryColor: fields.secondaryColor || loadedEst.establishment.brandSecondary,
          };
        }
      }
      const orgGate = await gateOrgGeneration({
        adminClient,
        userId,
        account: gated.account,
        establishmentRole,
      });
      if (!orgGate.ok) {
        if (idemKey) await guard.failIdempotent(idemKey);
        return NextResponse.json({ error: orgGate.error }, { status: orgGate.status });
      }
      organizationId = orgGate.organizationId;
    }
    const format = resolvePlvFormat(fields.format)!;
    const layoutPatch = parsePlvLayoutPatch(body?.layout);
    if (!layoutPatch) {
      if (idemKey) await guard.failIdempotent(idemKey);
      return NextResponse.json({ error: "Mise en page invalide." }, { status: 400 });
    }
    const decoded = decodePngOrJpegBase64(body?.imageDataUrl);
    if (!decoded) {
      if (idemKey) await guard.failIdempotent(idemKey);
      return NextResponse.json(
        { error: "Image finale invalide ou trop volumineuse (max ~5 Mo)." },
        { status: 400 },
      );
    }

    const title = (layoutPatch.title || fields.productName || fields.adCopy || "Affiche PLV").slice(0, 400);
    const templateId = typeof body?.templateId === "string" ? body.templateId.slice(0, 80) : undefined;
    const rawBackgroundPath =
      typeof body?.backgroundPath === "string" ? body.backgroundPath.trim().slice(0, 220) : "";
    const backgroundPath =
      rawBackgroundPath &&
      rawBackgroundPath.startsWith(`${userId}/`) &&
      isSafeCreationImagePath(rawBackgroundPath)
        ? rawBackgroundPath
        : undefined;

    const metaLayout = layoutWithoutLogo({ ...layoutPatch, logoDataUrl: undefined });

    if (gated.mode === "supabase") {
      const uploaded = await uploadCreationImage({
        userId,
        bytes: decoded.bytes,
        mime: decoded.mime,
      });
      if (!uploaded.ok) {
        if (idemKey) await guard.failIdempotent(idemKey);
        return NextResponse.json(
          { error: `${uploaded.error} Aucun quota n'a été consommé.` },
          { status: 503 },
        );
      }

      const content = serializePlvContent({
        kind: "image",
        path: uploaded.path,
        format: format.label,
        mime: decoded.mime,
        width: format.exportWidth,
        height: format.exportHeight,
        style: fields.style,
        plv: {
          support: fields.support,
          style: fields.style,
          templateId,
          backgroundPath,
          layout: metaLayout,
          fields: {
            support: fields.support,
            format: fields.format,
            productName: fields.productName,
            description: fields.description,
            priceOriginal: fields.priceOriginal,
            pricePromo: fields.pricePromo,
            discountPercent: fields.discountPercent,
            dateStart: fields.dateStart,
            dateEnd: fields.dateEnd,
            storeName: fields.storeName,
            adCopy: fields.adCopy,
            companyName: fields.companyName,
            primaryColor: fields.primaryColor,
            secondaryColor: fields.secondaryColor,
            style: fields.style,
            mood: fields.mood,
          },
        },
      });

      if (content.length > 19000) {
        if (idemKey) await guard.failIdempotent(idemKey);
        return NextResponse.json(
          { error: "Métadonnées trop volumineuses pour l'enregistrement." },
          { status: 400 },
        );
      }

      if (!shouldConsumeImageQuota()) {
        const adminClient = createSupabaseAdminClient();
        const saved = await saveDemoCreationSupabase(
          { userId, tool: TOOL, title, content },
          { admin: adminClient },
        );
        const imageUrl = await signCreationImageUrl(gated.context.supabase, uploaded.path, {
          ownerUserId: userId,
        });
        const payload = {
          kind: "image" as const,
          id: saved?.id ?? null,
          persisted: Boolean(saved?.id),
          persistReason: saved?.id ? undefined : demoPersistSkipReason(Boolean(adminClient)),
          title,
          imageUrl,
          format: format.label,
          used: gated.imageUsed,
          limit: gated.imageLimit,
          remaining: Math.max(0, (gated.imageLimit ?? 0) - (gated.imageUsed ?? 0)),
          quotas: {
            images: {
              used: gated.imageUsed,
              limit: gated.imageLimit,
              remaining: Math.max(0, (gated.imageLimit ?? 0) - (gated.imageUsed ?? 0)),
            },
          },
          debited: false as const,
          demo: true as const,
        };
        if (idemKey) await guard.completeIdempotent(idemKey, 200, payload);
        return NextResponse.json(payload);
      }

      const rpcArgs: Record<string, unknown> = {
        p_tool: TOOL,
        p_title: title,
        p_content: content,
        p_demo: false,
      };
      attachRecordRpcScope(rpcArgs, { establishmentId, organizationId });
      const { data, error } = await callRecordRpc(gated.context.supabase, "record_image_creation", rpcArgs);
      if (error) {
        if (idemKey) await guard.failIdempotent(idemKey);
        return recordImageErrorResponse(error, {
          limit: gated.imageLimit!,
          plan: gated.account!.plan,
        });
      }

      const recorded = data as {
        id?: string;
        used?: number;
        limit?: number;
        remaining?: number;
      } | null;
      const imageUrl = await signCreationImageUrl(gated.context.supabase, uploaded.path, {
        ownerUserId: userId,
      });

      const payload = {
        kind: "image" as const,
        id: recorded?.id ?? null,
        title,
        imageUrl,
        format: format.label,
        used: recorded?.used ?? gated.imageUsed! + 1,
        limit: recorded?.limit ?? gated.imageLimit,
        remaining: recorded?.remaining ?? Math.max(0, gated.imageLimit! - gated.imageUsed! - 1),
        quotas: {
          images: {
            used: recorded?.used ?? gated.imageUsed! + 1,
            limit: recorded?.limit ?? gated.imageLimit,
            remaining: recorded?.remaining ?? Math.max(0, gated.imageLimit! - gated.imageUsed! - 1),
          },
        },
        debited: true as const,
      };
      if (idemKey) await guard.completeIdempotent(idemKey, 200, payload);
      return NextResponse.json(payload);
    }

    const dataUrl = `data:${decoded.mime};base64,${decoded.bytes.toString("base64")}`;
    const content = serializePlvContent({
      kind: "image",
      dataUrl,
      format: format.label,
      mime: decoded.mime,
      width: format.exportWidth,
      height: format.exportHeight,
      style: fields.style,
      plv: {
        support: fields.support,
        style: fields.style,
        templateId,
        layout: metaLayout,
        fields,
      },
    });

    if (!shouldConsumeImageQuota()) {
      const saved = await saveDemoCreationLocal({ userId, tool: TOOL, title, content });
      const localUser = gated.mode === "local" ? gated.context.localUser : null;
      const account = localUser ? publicUser(localUser) : null;
      const payload = {
        kind: "image" as const,
        id: saved.id,
        title,
        imageUrl: dataUrl,
        format: format.label,
        used: account?.quotas.images.used ?? 0,
        limit: account?.quotas.images.limit ?? 0,
        remaining: account?.quotas.images.remaining ?? 0,
        quotas: { images: account?.quotas.images },
        localImageUsed: localUser ? localImageUsed(localUser) : 0,
        debited: false as const,
        demo: true as const,
      };
      if (idemKey) await guard.completeIdempotent(idemKey, 200, payload);
      return NextResponse.json(payload);
    }

    const updated = incrementImageUsage(userId);
    if (!updated) {
      if (idemKey) await guard.failIdempotent(idemKey);
      return NextResponse.json({ error: "Compte introuvable." }, { status: 404 });
    }
    const creation = addCreation({
      userId,
      tool: TOOL,
      title,
      content,
      demo: false,
    });
    const account = publicUser(updated);
    const payload = {
      kind: "image" as const,
      id: creation.id,
      title,
      imageUrl: dataUrl,
      format: format.label,
      used: account.quotas.images.used,
      limit: account.quotas.images.limit,
      remaining: account.quotas.images.remaining,
      quotas: { images: account.quotas.images },
      localImageUsed: localImageUsed(updated),
      debited: true as const,
    };
    if (idemKey) await guard.completeIdempotent(idemKey, 200, payload);
    return NextResponse.json(payload);
  } catch (error) {
    if (idemKey && guard) await guard.failIdempotent(idemKey).catch(() => undefined);
    console.error(error instanceof Error ? error.message : "plv_error");
    if (isRequestGuardUnavailable(error)) {
      return NextResponse.json(
        { error: "La limitation de débit persistante n'est pas disponible. Réessayez plus tard." },
        { status: 503 },
      );
    }
    return NextResponse.json({ error: "Une erreur est survenue." }, { status: 500 });
  } finally {
    if (lockKey && guard) await guard.releaseLock(lockKey).catch(() => undefined);
  }
}
