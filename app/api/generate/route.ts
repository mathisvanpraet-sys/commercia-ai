import { openaiFetch } from "@/lib/ai/openai-gateway";
import { isPreviewAiSpendLocked, mustSimulateAiProvider, previewAiSimulationPrefix } from "@/lib/ai/runtime";
import { shouldConsumeGenerationQuota } from "@/lib/billing/demo-quota";
import { assertToolCallable, getToolAccess } from "@/lib/billing/plan-access";
import { getPlan, getTool, planName } from "@/lib/catalog";
import { demoResult } from "@/lib/demo";
import { buildPrompt } from "@/lib/prompts";
import { accountContext } from "@/lib/server/account-source";
import {
  loadEstablishmentForUser,
  mergeEstablishmentIntoFields,
  parseEstablishmentId,
} from "@/lib/server/establishment-context";
import { gateOrgGeneration } from "@/lib/server/org-generation-gate";
import { createRequestGuard, readIdempotencyKey } from "@/lib/server/request-guard";
import { createSupabaseAdminClient } from "@/lib/server/supabase-admin";
import { ensureSupabaseAccount } from "@/lib/supabase/ensure-account";
import { ADMIN_TEST_LIMIT } from "@/lib/server/admin";
import { addCreation, assertQuota, incrementUsage, publicUser } from "@/lib/server/store";
import { saveDemoCreationLocal, saveDemoCreationSupabase } from "@/lib/server/save-demo-creation";
import { attachEstablishmentRpcArg } from "@/lib/server/record-generation-args";
import {
  EMAIL_UNVERIFIED_ERROR,
  isEmailVerifiedForPaidAction,
} from "@/lib/server/email-verified";
import { NextResponse } from "next/server";

function cleanFields(tool: string, input: unknown) {
  const definition = getTool(tool);
  if (!definition || !input || typeof input !== "object") return null;
  const source = input as Record<string, unknown>;
  const fields: Record<string, string> = {};
  for (const field of definition.fields) {
    const value = source[field.name];
    if (typeof value !== "string") return null;
    const text = value.replace(/[\u0000-\u001F]/g, " ").trim();
    const max = field.type === "textarea" ? 1200 : 400;
    if (!text || text.length > max) return null;
    if (field.type === "select" && field.options && !field.options.includes(text)) return null;
    fields[field.name] = text;
  }
  return { definition, fields };
}

function openAIErrorMessage(data: { error?: { code?: string; message?: string; type?: string } }) {
  const code = data.error?.code ?? "";
  const type = data.error?.type ?? "";
  const message = (data.error?.message ?? "").toLowerCase();
  if (code === "credit_balance_exhausted" || code === "insufficient_quota") {
    return "Le compte OpenAI n'a plus de crédits. Restez en mode démo, ou ajoutez des crédits puis réessayez en mode réel.";
  }
  if (code === "invalid_api_key" || message.includes("incorrect api key")) {
    return "La clé OpenAI configurée sur le serveur est invalide. Le mode démo reste disponible.";
  }
  if (code === "rate_limit_exceeded" || type === "rate_limit_error") {
    return "OpenAI est temporairement saturé. Réessayez dans un instant.";
  }
  if (
    code === "context_length_exceeded" ||
    message.includes("context length") ||
    message.includes("maximum context")
  ) {
    return "Le texte demandé est trop long pour le modèle. Raccourcissez vos champs, puis réessayez.";
  }
  if (code === "timeout" || message.includes("timed out") || message.includes("timeout")) {
    return "OpenAI a mis trop de temps à répondre. Réessayez dans un instant.";
  }
  if (code === "model_not_found" || message.includes("model")) {
    return "Le modèle d'IA configuré est indisponible pour le moment. Réessayez plus tard ou passez en mode démo.";
  }
  return "La génération réelle a échoué. Vous pouvez continuer en mode démo depuis les paramètres.";
}

function recordErrorResponse(
  error: { message?: string; code?: string },
  options: {
    admin: boolean;
    limit: number;
    plan: "free" | "premium" | "pro" | "business";
    minPlan: "free" | "premium" | "pro" | "business";
  }
) {
  const text = (error.message ?? "").toLowerCase();
  const code = (error.code ?? "").toLowerCase();
  console.error("record_generation_failed", code || "no_code", text.slice(0, 180));

  if (text.includes("monthly quota") || text.includes("admin test quota")) {
    return NextResponse.json(
      {
        error: options.admin
          ? `Quota de test administrateur atteint (${options.limit} générations ce mois-ci).`
          : quotaMessage(options.limit, options.plan),
      },
      { status: 403 }
    );
  }
  if (text.includes("plan does not include")) {
    return NextResponse.json({ error: planMessage(options.minPlan) }, { status: 403 });
  }
  if (text.includes("admin required")) {
    return NextResponse.json({ error: "Accès administrateur refusé." }, { status: 403 });
  }
  if (text.includes("org role cannot generate")) {
    return NextResponse.json(
      { error: "Votre rôle dans l'organisation ne permet pas de générer du contenu." },
      { status: 403 },
    );
  }
  if (text.includes("establishment not in organization") || text.includes("establishment requires")) {
    return NextResponse.json(
      { error: "Établissement invalide pour cette organisation." },
      { status: 400 },
    );
  }
  if (text.includes("unknown tool")) {
    return NextResponse.json(
      { error: "Cet outil n'est pas encore disponible sur la base. Vérifiez la configuration Supabase." },
      { status: 400 }
    );
  }
  if (
    text.includes("creations_tool_check") ||
    text.includes("check constraint") ||
    text.includes("violates check")
  ) {
    return NextResponse.json(
      { error: "Cet outil n'est pas accepté par la base de données. Vérifiez la contrainte des créations." },
      { status: 400 }
    );
  }
  if (code === "pgrst202" || text.includes("could not find the function")) {
    return NextResponse.json(
      { error: "La fonction d'enregistrement est introuvable sur la base. Vérifiez les migrations Supabase." },
      { status: 503 }
    );
  }
  return NextResponse.json(
    { error: "La génération n'a pas pu être enregistrée. Aucun crédit n'a été validé côté historique." },
    { status: 400 }
  );
}

function extractOutputText(data: {
  output_text?: string;
  output?: Array<{ content?: Array<{ text?: string; type?: string }> }>;
}) {
  if (typeof data.output_text === "string" && data.output_text.trim()) {
    return data.output_text.trim();
  }
  const parts = data.output?.flatMap((item) => item.content ?? []) ?? [];
  return parts
    .map((part) => part.text)
    .filter((text): text is string => Boolean(text))
    .join("\n")
    .trim();
}

function quotaMessage(limit: number, plan: "free" | "premium" | "pro" | "business") {
  return `Vous avez utilisé vos ${limit} générations de l'offre ${planName(plan)} ce mois-ci.`;
}

function planMessage(required: "free" | "premium" | "pro" | "business") {
  if (required === "business") return "Cet outil est inclus à partir de l'offre Business.";
  if (required === "pro") return "Cet outil est inclus à partir de l'offre Pro.";
  if (required === "premium") return "Cet outil est inclus à partir de l'offre Premium.";
  return "Cet outil n'est pas inclus dans votre offre.";
}

function toolGateMessage(reason: "unknown" | "plan" | "not_operational", minPlan?: "free" | "premium" | "pro" | "business") {
  if (reason === "not_operational") {
    return "Cet outil n'est pas encore opérationnel. Aucune génération ni quota n'a été consommé.";
  }
  if (reason === "unknown") {
    return "Outil inconnu.";
  }
  return planMessage(minPlan ?? "premium");
}

async function composeResult(demo: boolean, tool: string, fields: Record<string, string>) {
  if (demo) {
    return {
      result: `Démonstration — texte d'exemple, non rédigé par l'IA.\n\n${demoResult(tool, fields)}`,
      demo: true as const,
    };
  }
  const apiKey = process.env.OPENAI_API_KEY?.trim() ?? "";
  if (!mustSimulateAiProvider() && !apiKey) {
    return {
      error: "Aucune clé OpenAI n'est configurée. Repassez en mode démo pour tester sans l'API.",
      status: 503,
    };
  }
  const prompt = buildPrompt(tool, fields);
  if (!prompt) return { error: "Outil inconnu.", status: 400 };

  const response = await openaiFetch("/v1/responses", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "gpt-4.1-mini",
      input: prompt,
      temperature: 0.7,
      // Assistant needs a longer structured plan; other tools stay compact.
      max_output_tokens: tool === "assistant" ? 2500 : 1200,
    }),
  });
  const data = await response.json();
  if (!response.ok) {
    console.error(data?.error?.code ?? "openai_error");
    return { error: openAIErrorMessage(data), status: 502 };
  }
  const result = extractOutputText(data);
  if (!result) return { error: "L'IA n'a renvoyé aucun texte.", status: 502 };
  // Ne jamais présenter un fallback local comme une génération OpenAI.
  if (result.startsWith("Démonstration —")) {
    return { error: "Réponse OpenAI invalide.", status: 502 };
  }
  if (isPreviewAiSpendLocked()) {
    return {
      result: `${previewAiSimulationPrefix()}${result}`,
      demo: true as const,
    };
  }
  return { result, demo: false as const };
}

function savedTitle(fields: Record<string, string>, menu: string) {
  return fields.sujet || fields.produit || fields.offre || fields.activite || fields.objectif || fields.besoin || menu;
}

export async function POST(request: Request) {
  let lockKey: string | null = null;
  let guard: ReturnType<typeof createRequestGuard> | null = null;
  let idemKey: string | null = null;
  try {
    const body = await request.json();
    const tool = typeof body.tool === "string" ? body.tool : "";

    const context = await accountContext();
    if (context.kind === "none") {
      return NextResponse.json({ error: "Connectez-vous pour générer un contenu." }, { status: 401 });
    }

    const toolKind = getToolAccess(tool)?.kind;
    if (tool === "calendrier") {
      return NextResponse.json(
        { error: "Utilisez /api/calendrier pour le calendrier marketing 30 jours." },
        { status: 400 },
      );
    }
    if (toolKind === "image") {
      return NextResponse.json(
        { error: "Utilisez /api/media/image pour les visuels. Aucun quota texte n'a été consommé." },
        { status: 400 },
      );
    }
    if (toolKind === "video") {
      return NextResponse.json(
        { error: "Utilisez /api/media/video pour les vidéos. Aucun quota texte n'a été consommé." },
        { status: 400 },
      );
    }

    const cleaned = cleanFields(tool, body.fields);
    if (!cleaned) {
      return NextResponse.json(
        { error: "Remplissez tous les champs avec des textes courts avant de générer." },
        { status: 400 }
      );
    }

    const userId = context.kind === "supabase" ? context.authUser.id : context.localUser.id;
    guard = createRequestGuard({
      userId,
      supabase: context.kind === "supabase" ? context.supabase : null,
    });
    lockKey = `${tool}`;
    idemKey = readIdempotencyKey(request);

    if (idemKey) {
      const begun = await guard.beginIdempotent(idemKey, `generate:${tool}`);
      if (begun.state === "in_progress") {
        return NextResponse.json(
          { error: "Une génération est déjà en cours. Attendez la fin avant de relancer." },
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
        { error: "Une génération est déjà en cours. Attendez la fin avant de relancer." },
        { status: 429 }
      );
    }

    const allowed = await guard.claimRateLimit(`generate:${tool}`, 8, 60);
    if (!allowed) {
      if (idemKey) await guard.failIdempotent(idemKey);
      return NextResponse.json(
        { error: "Limite de 8 générations par minute atteinte. Patientez un peu, puis réessayez." },
        { status: 429 }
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
      let generationFields = cleaned.fields;
      let establishmentRole: import("@/lib/org/limits").OrgRole | null | undefined;
      if (adminClient) {
        const loadedEst = await loadEstablishmentForUser(adminClient, userId, establishmentId);
        if (!loadedEst.ok) {
          if (idemKey) await guard.failIdempotent(idemKey);
          return NextResponse.json({ error: loadedEst.error }, { status: loadedEst.status });
        }
        establishmentRole = loadedEst.role;
        establishmentId = loadedEst.establishment?.id ?? null;
        generationFields = mergeEstablishmentIntoFields(cleaned.fields, loadedEst.establishment, tool);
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

      // Admin test mode skips local demo placeholders; Preview still simulates server-side.
      const demoMode = !admin && account.mode === "demo";
      const consumeQuota = shouldConsumeGenerationQuota({ demo: demoMode, admin });

      if (consumeQuota && account.used >= account.limit) {
        if (idemKey) await guard.failIdempotent(idemKey);
        return NextResponse.json(
          {
            error: admin
              ? `Quota de test administrateur atteint (${account.limit} générations ce mois-ci).`
              : quotaMessage(account.limit, account.plan),
          },
          { status: 403 }
        );
      }

      const composed = await composeResult(demoMode, tool, generationFields);
      if ("error" in composed) {
        if (idemKey) await guard.failIdempotent(idemKey);
        return NextResponse.json({ error: composed.error }, { status: composed.status });
      }

      // Demo placeholders: save history without record_generation (never increments usage).
      if (!consumeQuota) {
        const title = savedTitle(cleaned.fields, cleaned.definition.menu).slice(0, 400);
        const saved = await saveDemoCreationSupabase(
          {
            userId,
            tool,
            title,
            content: composed.result,
          },
          { admin: adminClient },
        );
        if (!saved) {
          console.error(
            JSON.stringify({
              scope: "demo.creation",
              event: "generate_demo_not_persisted",
              tool,
              hasAdminClient: Boolean(adminClient),
            }),
          );
        }
        const payload = {
          result: composed.result,
          demo: true as const,
          creationId: saved?.id ?? null,
          persisted: Boolean(saved?.id),
          used: account.used,
          limit: account.limit,
          remaining: account.remaining,
          adminTest: admin,
        };
        if (idemKey) await guard.completeIdempotent(idemKey, 200, payload);
        return NextResponse.json(payload);
      }

      const title = savedTitle(cleaned.fields, cleaned.definition.menu).slice(0, 400);
      const rpcArgs: Record<string, unknown> = {
        p_tool: tool,
        p_title: title,
        p_content: composed.result.slice(0, 20000),
        p_demo: false,
      };
      // Production: omit unless set. Preview: always pass 5th arg (null ok) to
      // disambiguate rg4/rg5 PostgREST overloads.
      if (!admin) attachEstablishmentRpcArg(rpcArgs, establishmentId);
      const { data, error } = await context.supabase.rpc(
        admin ? "record_admin_generation" : "record_generation",
        rpcArgs,
      );
      if (error) {
        if (idemKey) await guard.failIdempotent(idemKey);
        // Génération OK mais sauvegarde refusée : ne pas renvoyer le texte comme « sauvé ».
        return recordErrorResponse(error, {
          admin,
          limit: account.limit,
          plan: account.plan,
          minPlan: cleaned.definition.minPlan,
        });
      }

      const recorded = data as { used?: number; limit?: number; remaining?: number } | null;
      const payload = {
        result: composed.result,
        demo: false as const,
        used: recorded?.used ?? account.used + 1,
        limit: recorded?.limit ?? (admin ? ADMIN_TEST_LIMIT : getPlan(account.plan).generations),
        remaining: recorded?.remaining ?? Math.max(0, account.limit - account.used - 1),
        adminTest: admin,
      };
      if (idemKey) await guard.completeIdempotent(idemKey, 200, payload);
      return NextResponse.json(payload);
    }

    const user = context.localUser;
    const gate = assertToolCallable(user.plan, tool);
    if (!gate.ok) {
      if (idemKey) await guard.failIdempotent(idemKey);
      return NextResponse.json(
        { error: toolGateMessage(gate.reason, gate.access?.minPlan ?? cleaned.definition.minPlan) },
        { status: gate.reason === "not_operational" ? 503 : 403 },
      );
    }

    const localDemo = user.mode === "demo";
    const localConsume = shouldConsumeGenerationQuota({ demo: localDemo });
    if (localConsume) {
      const quota = assertQuota(user.id);
      if ("error" in quota && quota.error) {
        if (idemKey) await guard.failIdempotent(idemKey);
        return NextResponse.json({ error: quota.error }, { status: 403 });
      }
    }

    const composed = await composeResult(localDemo, tool, cleaned.fields);
    if ("error" in composed) {
      if (idemKey) await guard.failIdempotent(idemKey);
      return NextResponse.json({ error: composed.error }, { status: composed.status });
    }

    if (!localConsume) {
      const account = publicUser(user);
      const title = savedTitle(cleaned.fields, cleaned.definition.menu);
      const saved = await saveDemoCreationLocal({
        userId: user.id,
        tool,
        title,
        content: composed.result,
      });
      const payload = {
        result: composed.result,
        demo: true as const,
        creationId: saved.id,
        persisted: true as const,
        used: account.used,
        limit: account.limit,
        remaining: account.remaining,
      };
      if (idemKey) await guard.completeIdempotent(idemKey, 200, payload);
      return NextResponse.json(payload);
    }

    // Incrémente seulement après succès de génération réelle.
    const savedUser = incrementUsage(user.id);
    addCreation({
      userId: user.id,
      tool,
      title: savedTitle(cleaned.fields, cleaned.definition.menu),
      content: composed.result,
      demo: false,
    });
    const account = publicUser(savedUser ?? user);
    const payload = {
      result: composed.result,
      demo: false as const,
      used: account.used,
      limit: account.limit,
      remaining: account.remaining,
    };
    if (idemKey) await guard.completeIdempotent(idemKey, 200, payload);
    return NextResponse.json(payload);
  } catch (error) {
    if (idemKey && guard) await guard.failIdempotent(idemKey).catch(() => undefined);
    console.error(error instanceof Error ? error.message : "generate_error");
    return NextResponse.json({ error: "Une erreur est survenue." }, { status: 500 });
  } finally {
    if (lockKey && guard) await guard.releaseLock(lockKey).catch(() => undefined);
  }
}
