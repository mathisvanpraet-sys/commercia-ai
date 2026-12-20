import { shouldConsumeImageQuota } from "@/lib/billing/demo-quota";
import { assertToolCallable, IMAGE_QUOTAS } from "@/lib/billing/plan-access";
import { getTool, planName } from "@/lib/catalog";
import { serializeImageContent } from "@/lib/media/image-content";
import { resolveImageFormat } from "@/lib/media/image-formats";
import { buildImageAdPrompt } from "@/lib/media/image-prompt";
import { generateOpenAIImage, isImageProviderConfigured } from "@/lib/media/openai-image";
import { signCreationImageUrl, uploadCreationImage } from "@/lib/media/image-storage";
import { accountContext } from "@/lib/server/account-source";
import {
  loadEstablishmentForUser,
  mergeEstablishmentIntoFields,
  parseEstablishmentId,
} from "@/lib/server/establishment-context";
import { gateOrgGeneration } from "@/lib/server/org-generation-gate";
import { createRequestGuard, isRequestGuardUnavailable, readIdempotencyKey } from "@/lib/server/request-guard";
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
import {
  EMAIL_UNVERIFIED_ERROR,
  isEmailVerifiedForPaidAction,
} from "@/lib/server/email-verified";
import { ensureSupabaseAccount } from "@/lib/supabase/ensure-account";
import { NextResponse } from "next/server";

const OPTIONAL_IMAGE_FIELDS = new Set([
  "commerce",
  "description",
  "prix",
  "promo",
  "date",
  "texte",
  "couleurs",
  "ambiance",
  "public",
]);

function cleanImageFields(tool: string, input: unknown) {
  const definition = getTool(tool);
  if (!definition || !input || typeof input !== "object") return null;
  const source = input as Record<string, unknown>;
  const fields: Record<string, string> = {};
  for (const field of definition.fields) {
    const value = source[field.name];
    if (typeof value !== "string") return null;
    const text = value.replace(/[\u0000-\u001F]/g, " ").trim();
    const max = field.type === "textarea" ? 1200 : 400;
    const optional = OPTIONAL_IMAGE_FIELDS.has(field.name);
    if (text.length > max) return null;
    if (!text && !optional) return null;
    if (text && field.type === "select" && field.options && !field.options.includes(text)) {
      return null;
    }
    if (!text && field.type === "select") return null;
    fields[field.name] = text;
  }
  if (!fields.produit?.trim()) return null;
  if (!resolveImageFormat(fields.format ?? "")) return null;
  return { definition, fields };
}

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
  options: { limit: number; plan: "free" | "premium" | "pro" | "business"; minPlan: string },
) {
  const text = (error.message ?? "").toLowerCase();
  const code = (error.code ?? "").toLowerCase();
  console.error("record_image_creation_failed", code || "no_code", text.slice(0, 180));

  if (text.includes("monthly image quota") || text.includes("image quota not available")) {
    return NextResponse.json(
      { error: imageQuotaMessage(options.limit, options.plan) },
      { status: 403 },
    );
  }
  if (text.includes("plan does not include")) {
    return NextResponse.json({ error: toolGateMessage("plan", options.minPlan) }, { status: 403 });
  }
  if (code === "pgrst202" || code === "pgrst203" || text.includes("could not find the function")) {
    return NextResponse.json(
      {
        error:
          "La fonction d'enregistrement image est introuvable. Appliquez add-image-creation-rpc.sql sur Preview.",
      },
      { status: 503 },
    );
  }
  const classified = classifyRecordRpcError(
    error,
    "La génération n'a pas pu être enregistrée. Aucun crédit image n'a été validé.",
  );
  return NextResponse.json(
    { error: classified.error, code: classified.code },
    { status: classified.status },
  );
}

function savedTitle(fields: Record<string, string>, menu: string) {
  return fields.produit || fields.texte || menu;
}

/**
 * Image generation entry (V2 visuels).
 * Order: gate → provider → storage → RPC (debit only after success).
 */
export async function POST(request: Request) {
  let lockKey: string | null = null;
  let guard: ReturnType<typeof createRequestGuard> | null = null;
  let idemKey: string | null = null;
  try {
    const body = await request.json().catch(() => null);
    const tool = typeof body?.tool === "string" ? body.tool.trim() : "visuels";
    if (tool === "plv") {
      return NextResponse.json(
        { error: "Utilisez /api/media/plv pour les affiches et la PLV." },
        { status: 400 },
      );
    }

    const context = await accountContext();
    if (context.kind === "none") {
      return NextResponse.json({ error: "Connectez-vous pour générer un visuel." }, { status: 401 });
    }

    // Plan/quota gates run before provider check so Free testers see Premium upsell,
    // not a misleading "provider not configured" 503.
    const cleaned = cleanImageFields(tool, body?.fields);
    if (!cleaned) {
      return NextResponse.json(
        { error: "Indiquez au minimum le produit, le format et le style avant de générer." },
        { status: 400 },
      );
    }

    const format = resolveImageFormat(cleaned.fields.format)!;
    const userId = context.kind === "supabase" ? context.authUser.id : context.localUser.id;
    guard = createRequestGuard({
      userId,
      supabase: context.kind === "supabase" ? context.supabase : null,
    });
    lockKey = `image:${tool}`;
    idemKey = readIdempotencyKey(request);

    if (idemKey) {
      const begun = await guard.beginIdempotent(idemKey, `image:${tool}`);
      if (begun.state === "in_progress") {
        return NextResponse.json(
          { error: "Une génération d'image est déjà en cours. Attendez la fin avant de relancer." },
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
        { error: "Une génération d'image est déjà en cours. Attendez la fin avant de relancer." },
        { status: 429 },
      );
    }

    const allowed = await guard.claimRateLimit(`image:${tool}`, 8, 60);
    if (!allowed) {
      if (idemKey) await guard.failIdempotent(idemKey);
      return NextResponse.json(
        { error: "Limite de 8 générations par minute atteinte. Patientez un peu, puis réessayez." },
        { status: 429 },
      );
    }

    if (context.kind === "supabase") {
      const loaded = await ensureSupabaseAccount(context.supabase, context.authUser);
      if ("error" in loaded) {
        if (idemKey) await guard.failIdempotent(idemKey);
        return NextResponse.json({ error: loaded.error }, { status: loaded.status });
      }
      const account = loaded.account;
      if (!isEmailVerifiedForPaidAction(account)) {
        if (idemKey) await guard.failIdempotent(idemKey);
        return NextResponse.json({ error: EMAIL_UNVERIFIED_ERROR }, { status: 403 });
      }
      const admin = account.isAdmin === true;

      if (!admin) {
        const gate = assertToolCallable(account.plan, tool);
        if (!gate.ok) {
          if (idemKey) await guard.failIdempotent(idemKey);
          return NextResponse.json(
            { error: toolGateMessage(gate.reason, gate.access?.minPlan ?? cleaned.definition.minPlan) },
            { status: gate.reason === "not_operational" ? 503 : 403 },
          );
        }
      }

      const adminClient = createSupabaseAdminClient();
      let establishmentId: string | null = parseEstablishmentId(body);
      let imageFields = cleaned.fields;
      let establishmentRole: import("@/lib/org/limits").OrgRole | null | undefined;
      let organizationId: string | null = null;
      if (adminClient) {
        const loadedEst = await loadEstablishmentForUser(adminClient, userId, establishmentId);
        if (!loadedEst.ok) {
          if (idemKey) await guard.failIdempotent(idemKey);
          return NextResponse.json({ error: loadedEst.error }, { status: loadedEst.status });
        }
        establishmentRole = loadedEst.role;
        establishmentId = loadedEst.establishment?.id ?? null;
        imageFields = mergeEstablishmentIntoFields(cleaned.fields, loadedEst.establishment, tool);
      }
      const orgGate = await gateOrgGeneration({
        adminClient,
        userId,
        account,
        establishmentRole,
      });
      if (!orgGate.ok) {
        if (idemKey) await guard.failIdempotent(idemKey);
        return NextResponse.json({ error: orgGate.error }, { status: orgGate.status });
      }
      organizationId = orgGate.organizationId;

      const imageLimit = account.quotas?.images.limit ?? IMAGE_QUOTAS[account.plan];
      const imageUsed = account.quotas?.images.used ?? 0;
      const consumeImageQuota = shouldConsumeImageQuota();
      // Image quota is plan-based for everyone (no separate admin image bucket yet).
      if (consumeImageQuota && imageUsed >= imageLimit) {
        if (idemKey) await guard.failIdempotent(idemKey);
        return NextResponse.json(
          { error: imageQuotaMessage(imageLimit, account.plan) },
          { status: 403 },
        );
      }

      if (!isImageProviderConfigured()) {
        if (idemKey) await guard.failIdempotent(idemKey);
        return NextResponse.json(
          { error: "Aucun fournisseur d'images n'est configuré. Aucun quota n'a été consommé." },
          { status: 503 },
        );
      }

      const prompt = buildImageAdPrompt(imageFields);
      const generated = await generateOpenAIImage({ prompt, size: format.size });
      if (!generated.ok) {
        if (idemKey) await guard.failIdempotent(idemKey);
        return NextResponse.json({ error: generated.error }, { status: generated.status });
      }

      const uploaded = await uploadCreationImage({
        userId,
        bytes: generated.bytes,
        mime: generated.mime,
      });
      if (!uploaded.ok) {
        if (idemKey) await guard.failIdempotent(idemKey);
        return NextResponse.json(
          { error: `${uploaded.error} Aucun quota n'a été consommé.` },
          { status: 503 },
        );
      }

      const title = savedTitle(cleaned.fields, cleaned.definition.menu).slice(0, 400);
      const content = serializeImageContent({
        kind: "image",
        path: uploaded.path,
        format: format.label,
        mime: generated.mime,
        width: format.width,
        height: format.height,
        style: cleaned.fields.style,
      });

      if (!consumeImageQuota) {
        const saved = await saveDemoCreationSupabase(
          { userId, tool, title, content },
          { admin: adminClient },
        );
        const imageUrl = await signCreationImageUrl(context.supabase, uploaded.path, {
          ownerUserId: context.authUser.id,
        });
        const payload = {
          kind: "image" as const,
          id: saved?.id ?? null,
          persisted: Boolean(saved?.id),
          persistReason: saved?.id ? undefined : demoPersistSkipReason(Boolean(adminClient)),
          title,
          imageUrl,
          format: format.label,
          used: imageUsed,
          limit: imageLimit,
          remaining: Math.max(0, imageLimit - imageUsed),
          quotas: {
            images: {
              used: imageUsed,
              limit: imageLimit,
              remaining: Math.max(0, imageLimit - imageUsed),
            },
          },
          demo: true as const,
        };
        if (idemKey) await guard.completeIdempotent(idemKey, 200, payload);
        return NextResponse.json(payload);
      }

      const rpcArgs: Record<string, unknown> = {
        p_tool: tool,
        p_title: title,
        p_content: content,
        p_demo: false,
      };
      attachRecordRpcScope(rpcArgs, { establishmentId, organizationId });
      const { data, error } = await callRecordRpc(context.supabase, "record_image_creation", rpcArgs);
      if (error) {
        if (idemKey) await guard.failIdempotent(idemKey);
        return recordImageErrorResponse(error, {
          limit: imageLimit,
          plan: account.plan,
          minPlan: cleaned.definition.minPlan,
        });
      }

      const recorded = data as {
        id?: string;
        used?: number;
        limit?: number;
        remaining?: number;
      } | null;
      const imageUrl = await signCreationImageUrl(context.supabase, uploaded.path, {
        ownerUserId: context.authUser.id,
      });

      const payload = {
        kind: "image" as const,
        id: recorded?.id ?? null,
        title,
        imageUrl,
        format: format.label,
        used: recorded?.used ?? imageUsed + 1,
        limit: recorded?.limit ?? imageLimit,
        remaining: recorded?.remaining ?? Math.max(0, imageLimit - imageUsed - 1),
        quotas: {
          images: {
            used: recorded?.used ?? imageUsed + 1,
            limit: recorded?.limit ?? imageLimit,
            remaining: recorded?.remaining ?? Math.max(0, imageLimit - imageUsed - 1),
          },
        },
      };
      if (idemKey) await guard.completeIdempotent(idemKey, 200, payload);
      return NextResponse.json(payload);
    }

    // Local store (dev without Supabase)
    const gate = assertToolCallable(context.localUser.plan, tool);
    if (!gate.ok) {
      if (idemKey) await guard.failIdempotent(idemKey);
      return NextResponse.json(
        { error: toolGateMessage(gate.reason, gate.access?.minPlan ?? cleaned.definition.minPlan) },
        { status: gate.reason === "not_operational" ? 503 : 403 },
      );
    }
    const consumeLocalImageQuota = shouldConsumeImageQuota();
    const quota = consumeLocalImageQuota ? assertImageQuota(context.localUser.id) : { ok: true as const };
    if ("error" in quota && quota.error) {
      if (idemKey) await guard.failIdempotent(idemKey);
      return NextResponse.json({ error: quota.error }, { status: 403 });
    }

    if (!isImageProviderConfigured()) {
      if (idemKey) await guard.failIdempotent(idemKey);
      return NextResponse.json(
        { error: "Aucun fournisseur d'images n'est configuré. Aucun quota n'a été consommé." },
        { status: 503 },
      );
    }

    const prompt = buildImageAdPrompt(cleaned.fields);
    const generated = await generateOpenAIImage({ prompt, size: format.size });
    if (!generated.ok) {
      if (idemKey) await guard.failIdempotent(idemKey);
      return NextResponse.json({ error: generated.error }, { status: generated.status });
    }

    const dataUrl = `data:${generated.mime};base64,${generated.bytes.toString("base64")}`;
    const title = savedTitle(cleaned.fields, cleaned.definition.menu).slice(0, 400);
    const content = serializeImageContent({
      kind: "image",
      dataUrl,
      format: format.label,
      mime: generated.mime,
      width: format.width,
      height: format.height,
      style: cleaned.fields.style,
    });

    if (!consumeLocalImageQuota) {
      const saved = await saveDemoCreationLocal({
        userId: context.localUser.id,
        tool,
        title,
        content,
      });
      const account = publicUser(context.localUser);
      const payload = {
        kind: "image" as const,
        id: saved.id,
        title,
        imageUrl: dataUrl,
        format: format.label,
        used: account.quotas.images.used,
        limit: account.quotas.images.limit,
        remaining: account.quotas.images.remaining,
        quotas: { images: account.quotas.images },
        localImageUsed: localImageUsed(context.localUser),
        demo: true as const,
      };
      if (idemKey) await guard.completeIdempotent(idemKey, 200, payload);
      return NextResponse.json(payload);
    }

    const updated = incrementImageUsage(context.localUser.id);
    if (!updated) {
      if (idemKey) await guard.failIdempotent(idemKey);
      return NextResponse.json({ error: "Compte introuvable." }, { status: 404 });
    }
    const creation = addCreation({
      userId: context.localUser.id,
      tool,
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
    };
    if (idemKey) await guard.completeIdempotent(idemKey, 200, payload);
    return NextResponse.json(payload);
  } catch (error) {
    if (idemKey && guard) await guard.failIdempotent(idemKey).catch(() => undefined);
    console.error(error instanceof Error ? error.message : "image_generate_error");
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
