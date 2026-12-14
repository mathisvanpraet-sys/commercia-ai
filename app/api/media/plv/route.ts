import { assertToolCallable, IMAGE_QUOTAS } from "@/lib/billing/plan-access";
import { planName } from "@/lib/catalog";
import { generateOpenAIImage, isImageProviderConfigured } from "@/lib/media/openai-image";
import { signCreationImageUrl, uploadCreationImage } from "@/lib/media/image-storage";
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
  addCreation,
  assertImageQuota,
  incrementImageUsage,
  localImageUsed,
  publicUser,
} from "@/lib/server/store";
import { ensureSupabaseAccount } from "@/lib/supabase/ensure-account";
import { NextResponse } from "next/server";

const TOOL = "plv";
const hits = new Map<string, number[]>();
const inFlight = new Set<string>();

function recentHits(userId: string) {
  const now = Date.now();
  const recent = (hits.get(userId) ?? []).filter((time) => now - time < 60_000);
  hits.set(userId, recent);
  return recent;
}

function tooFast(userId: string) {
  return recentHits(userId).length >= 8;
}

function noteSuccess(userId: string) {
  const recent = recentHits(userId);
  recent.push(Date.now());
  hits.set(userId, recent);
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
  if (code === "pgrst202" || text.includes("could not find the function")) {
    return NextResponse.json(
      {
        error:
          "La fonction d'enregistrement image est introuvable. Appliquez create-image-rpc-preview.sql sur Preview.",
      },
      { status: 503 },
    );
  }
  return NextResponse.json(
    { error: "L'affiche n'a pas pu être enregistrée. Aucun crédit image n'a été validé." },
    { status: 400 },
  );
}

async function gateUser() {
  const context = await accountContext();
  if (context.kind === "none") {
    return { error: NextResponse.json({ error: "Connectez-vous pour créer une affiche." }, { status: 401 }) };
  }

  if (context.kind === "supabase") {
    const loaded = await ensureSupabaseAccount(context.supabase, context.authUser);
    if ("error" in loaded) {
      return { error: NextResponse.json({ error: loaded.error }, { status: loaded.status }) };
    }
    const account = loaded.account;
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
    if (imageUsed >= imageLimit) {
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
  const quota = assertImageQuota(context.localUser.id);
  if ("error" in quota && quota.error) {
    return { error: NextResponse.json({ error: quota.error }, { status: 403 }) };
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
 * - action=save: upload composed poster + debit 1 image via record_image_creation.
 */
export async function POST(request: Request) {
  let lockKey: string | null = null;
  try {
    const body = await request.json().catch(() => null);
    const action = typeof body?.action === "string" ? body.action.trim() : "";
    if (action !== "background" && action !== "save") {
      return NextResponse.json(
        { error: "Action invalide. Utilisez background ou save." },
        { status: 400 },
      );
    }

    const gated = await gateUser();
    if ("error" in gated && gated.error) return gated.error;

    const userId = gated.userId!;
    lockKey = `${userId}:plv:${action}`;
    if (inFlight.has(lockKey)) {
      return NextResponse.json(
        { error: "Une opération PLV est déjà en cours. Attendez la fin avant de relancer." },
        { status: 429 },
      );
    }
    inFlight.add(lockKey);

    if (tooFast(userId)) {
      return NextResponse.json(
        { error: "Limite de 8 requêtes image par minute atteinte. Patientez un peu." },
        { status: 429 },
      );
    }

    if (action === "background") {
      if (!isImageProviderConfigured()) {
        return NextResponse.json(
          { error: "Aucun fournisseur d'images n'est configuré. Aucun quota n'a été consommé." },
          { status: 503 },
        );
      }

      const fields = parsePlvFields(body?.fields);
      if (!fields) {
        return NextResponse.json(
          {
            error:
              "Complétez le support, le format, le style, les couleurs et au moins un produit ou texte publicitaire.",
          },
          { status: 400 },
        );
      }
      const format = resolvePlvFormat(fields.format)!;
      const layout = buildDefaultPlvLayout(fields);
      const prompt = buildPlvBackgroundPrompt(fields);
      const generated = await generateOpenAIImage({ prompt, size: format.openaiSize });
      if (!generated.ok) {
        return NextResponse.json({ error: generated.error }, { status: generated.status });
      }

      if (gated.mode === "supabase") {
        const uploaded = await uploadCreationImage({
          userId,
          bytes: generated.bytes,
          mime: generated.mime,
        });
        if (!uploaded.ok) {
          return NextResponse.json(
            { error: `${uploaded.error} Aucun quota n'a été consommé.` },
            { status: 503 },
          );
        }
        noteSuccess(userId);
        const backgroundUrl = await signCreationImageUrl(gated.context.supabase, uploaded.path);
        return NextResponse.json({
          kind: "plv-background",
          backgroundPath: uploaded.path,
          backgroundUrl,
          layout,
          format: format.label,
          width: format.exportWidth,
          height: format.exportHeight,
          debited: false,
        });
      }

      const dataUrl = `data:${generated.mime};base64,${generated.bytes.toString("base64")}`;
      noteSuccess(userId);
      return NextResponse.json({
        kind: "plv-background",
        backgroundPath: null,
        backgroundUrl: dataUrl,
        layout,
        format: format.label,
        width: format.exportWidth,
        height: format.exportHeight,
        debited: false,
      });
    }

    // action === "save"
    const fields = parsePlvFields(body?.fields);
    if (!fields) {
      return NextResponse.json({ error: "Champs affiche invalides." }, { status: 400 });
    }
    const format = resolvePlvFormat(fields.format)!;
    const layoutPatch = parsePlvLayoutPatch(body?.layout);
    if (!layoutPatch) {
      return NextResponse.json({ error: "Mise en page invalide." }, { status: 400 });
    }
    const decoded = decodePngOrJpegBase64(body?.imageDataUrl);
    if (!decoded) {
      return NextResponse.json(
        { error: "Image finale invalide ou trop volumineuse (max ~5 Mo)." },
        { status: 400 },
      );
    }

    const title = (layoutPatch.title || fields.productName || fields.adCopy || "Affiche PLV").slice(0, 400);
    const templateId = typeof body?.templateId === "string" ? body.templateId.slice(0, 80) : undefined;
    const backgroundPath =
      typeof body?.backgroundPath === "string" && body.backgroundPath.startsWith(`${userId}/`)
        ? body.backgroundPath.slice(0, 220)
        : undefined;

    const metaLayout = layoutWithoutLogo({ ...layoutPatch, logoDataUrl: undefined });

    if (gated.mode === "supabase") {
      const uploaded = await uploadCreationImage({
        userId,
        bytes: decoded.bytes,
        mime: decoded.mime,
      });
      if (!uploaded.ok) {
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
        return NextResponse.json(
          { error: "Métadonnées trop volumineuses pour l'enregistrement." },
          { status: 400 },
        );
      }

      const { data, error } = await gated.context.supabase.rpc("record_image_creation", {
        p_tool: TOOL,
        p_title: title,
        p_content: content,
        p_demo: false,
      });
      if (error) {
        return recordImageErrorResponse(error, {
          limit: gated.imageLimit!,
          plan: gated.account!.plan,
        });
      }

      noteSuccess(userId);
      const recorded = data as {
        id?: string;
        used?: number;
        limit?: number;
        remaining?: number;
      } | null;
      const imageUrl = await signCreationImageUrl(gated.context.supabase, uploaded.path);

      return NextResponse.json({
        kind: "image",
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
        debited: true,
      });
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

    const updated = incrementImageUsage(userId);
    if (!updated) {
      return NextResponse.json({ error: "Compte introuvable." }, { status: 404 });
    }
    const creation = addCreation({
      userId,
      tool: TOOL,
      title,
      content,
      demo: false,
    });
    noteSuccess(userId);
    const account = publicUser(updated);
    return NextResponse.json({
      kind: "image",
      id: creation.id,
      title,
      imageUrl: dataUrl,
      format: format.label,
      used: account.quotas.images.used,
      limit: account.quotas.images.limit,
      remaining: account.quotas.images.remaining,
      quotas: { images: account.quotas.images },
      localImageUsed: localImageUsed(updated),
      debited: true,
    });
  } finally {
    if (lockKey) inFlight.delete(lockKey);
  }
}
