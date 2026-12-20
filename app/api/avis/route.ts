import { openaiFetch } from "@/lib/ai/openai-gateway";
import { mustSimulateAiProvider } from "@/lib/ai/runtime";
import { shouldConsumeGenerationQuota } from "@/lib/billing/demo-quota";
import { assertToolCallable, TEXT_QUOTAS } from "@/lib/billing/plan-access";
import { planName } from "@/lib/catalog";
import { serializeAvisContent } from "@/lib/avis/content";
import {
  buildFallbackAvisResult,
  finalizeAvisGeneration,
  parseAvisGenerateResponse,
} from "@/lib/avis/parse";
import { buildAvisGeneratePrompt } from "@/lib/avis/prompt";
import { detectSensitiveSituations } from "@/lib/avis/sensitive";
import { parseAvisInput } from "@/lib/avis/validate";
import { ADMIN_TEST_LIMIT } from "@/lib/server/admin";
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
import { createRequestGuard, isRequestGuardUnavailable, readIdempotencyKey } from "@/lib/server/request-guard";
import {
  addCreation,
  assertQuota,
  incrementUsage,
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

const TOOL = "avis";

function extractOutputText(data: {
  output_text?: string;
  output?: Array<{ content?: Array<{ text?: string }> }>;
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

async function callOpenAi(prompt: string) {
  const apiKey = process.env.OPENAI_API_KEY?.trim() ?? "";
  if (!mustSimulateAiProvider() && apiKey.length < 20) {
    return { ok: false as const, error: "Aucune clé OpenAI configurée.", status: 503 };
  }
  let response: Response;
  try {
    response = await openaiFetch("/v1/responses", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4.1-mini",
        input: prompt,
        temperature: 0.55,
        max_output_tokens: 2200,
      }),
    });
  } catch {
    return { ok: false as const, error: "Impossible de joindre OpenAI.", status: 502 };
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    return {
      ok: false as const,
      error: "La génération a échoué. Aucun quota n'a été consommé.",
      status: 502,
    };
  }
  const text = extractOutputText(data);
  if (!text) {
    return { ok: false as const, error: "Réponse IA vide. Aucun quota n'a été consommé.", status: 502 };
  }
  return { ok: true as const, text };
}

/**
 * Analyze a review + generate 3 response variants.
 * Debits 1 text credit only after successful generation/save.
 */
export async function POST(request: Request) {
  let lockKey: string | null = null;
  let guard: ReturnType<typeof createRequestGuard> | null = null;
  let idemKey: string | null = null;
  try {
    const body = await request.json().catch(() => null);
    const input = parseAvisInput(body?.fields ?? body);
    if (!input) {
      return NextResponse.json(
        { error: "Collez un avis client valide (8 caractères minimum, 3500 max)." },
        { status: 400 },
      );
    }

    const context = await accountContext();
    if (context.kind === "none") {
      return NextResponse.json({ error: "Connectez-vous pour analyser un avis." }, { status: 401 });
    }

    const sensitive = detectSensitiveSituations(
      [input.review, input.context, input.customerName].filter(Boolean).join("\n"),
    );

    const userId = context.kind === "supabase" ? context.authUser.id : context.localUser.id;
    guard = createRequestGuard({
      userId,
      supabase: context.kind === "supabase" ? context.supabase : null,
    });
    lockKey = "avis";
    idemKey = readIdempotencyKey(request);

    if (idemKey) {
      const begun = await guard.beginIdempotent(idemKey, "avis:generate");
      if (begun.state === "in_progress") {
        return NextResponse.json({ error: "Une analyse est déjà en cours." }, { status: 429 });
      }
      if (begun.state === "done") {
        return NextResponse.json(begun.responseBody, { status: begun.responseStatus });
      }
    }

    const locked = await guard.acquireLock(lockKey);
    if (!locked) {
      if (idemKey) await guard.failIdempotent(idemKey);
      return NextResponse.json({ error: "Une analyse est déjà en cours." }, { status: 429 });
    }

    const rateOk = await guard.claimRateLimit("avis:generate", 8, 60);
    if (!rateOk) {
      if (idemKey) await guard.failIdempotent(idemKey);
      return NextResponse.json({ error: "Limite atteinte. Patientez une minute." }, { status: 429 });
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
        const gate = assertToolCallable(account.plan, TOOL);
        if (!gate.ok) {
          if (idemKey) await guard.failIdempotent(idemKey);
          return NextResponse.json(
            {
              error:
                gate.reason === "plan"
                  ? "L'assistant avis clients est inclus à partir de l'offre Premium."
                  : "Cet outil n'est pas encore opérationnel.",
            },
            { status: gate.reason === "not_operational" ? 503 : 403 },
          );
        }
      }

      const adminClient = createSupabaseAdminClient();
      let establishmentId: string | null = parseEstablishmentId(body);
      let workingInput = { ...input };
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
        if (loadedEst.establishment && !workingInput.companyName?.trim()) {
          workingInput = { ...workingInput, companyName: loadedEst.establishment.name };
        }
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

      const used = account.used ?? 0;
      const limit = admin ? ADMIN_TEST_LIMIT : (account.limit ?? TEXT_QUOTAS[account.plan]);
      const demo = !admin && account.mode === "demo";
      const consumeQuota = shouldConsumeGenerationQuota({ demo, admin });

      if (consumeQuota && used >= limit) {
        if (idemKey) await guard.failIdempotent(idemKey);
        return NextResponse.json(
          {
            error: admin
              ? `Quota de test administrateur atteint (${limit} générations ce mois-ci).`
              : `Vous avez utilisé vos ${limit} générations de l'offre ${planName(account.plan)} ce mois-ci.`,
          },
          { status: 403 },
        );
      }

      const shopName = workingInput.companyName || account.shopName || "";
      const fallback = buildFallbackAvisResult({
        review: workingInput.review,
        companyName: shopName,
        rating: workingInput.rating,
        customerName: workingInput.customerName,
        sensitive: sensitive.sensitive,
        sensitiveReasons: sensitive.reasons,
      });
      let analysis = fallback.analysis;
      let responses = fallback.responses;
      let usedFallback = true;

      if (!demo) {
        const ai = await callOpenAi(buildAvisGeneratePrompt(workingInput, sensitive.reasons));
        if (!ai.ok) {
          if (idemKey) await guard.failIdempotent(idemKey);
          return NextResponse.json({ error: ai.error }, { status: ai.status });
        }
        const parsed = parseAvisGenerateResponse(ai.text);
        if (!parsed) {
          if (idemKey) await guard.failIdempotent(idemKey);
          return NextResponse.json(
            { error: "Réponse IA illisible. Aucun quota n'a été consommé." },
            { status: 502 },
          );
        }
        const finalized = finalizeAvisGeneration({
          review: workingInput.review,
          companyName: shopName,
          rating: workingInput.rating,
          customerName: workingInput.customerName,
          analysis: {
            ...parsed.analysis,
            sensitive: parsed.analysis.sensitive || sensitive.sensitive,
            sensitiveReasons: [
              ...new Set([...parsed.analysis.sensitiveReasons, ...sensitive.reasons]),
            ],
            humanReviewRequired:
              parsed.analysis.humanReviewRequired || sensitive.sensitive,
          },
          responses: parsed.responses,
        });
        analysis = finalized.analysis;
        responses = finalized.responses;
        usedFallback = false;
      }

      const title = `Avis ${workingInput.platform} — ${analysis.sentiment}`.slice(0, 400);
      const content = serializeAvisContent({
        kind: "avis-assistant",
        version: 1,
        input: {
          ...workingInput,
          companyName: workingInput.companyName || account.shopName || "",
        },
        analysis,
        responses,
        selectedResponseId: responses[0]?.id,
        editedResponse: responses[0]?.text,
      });

      if (content.length > 19000) {
        if (idemKey) await guard.failIdempotent(idemKey);
        return NextResponse.json({ error: "Résultat trop volumineux." }, { status: 400 });
      }

      if (!consumeQuota) {
        const saved = await saveDemoCreationSupabase(
          { userId, tool: TOOL, title, content },
          { admin: adminClient },
        );
        const payload = {
          kind: "avis" as const,
          id: saved?.id ?? null,
          persisted: Boolean(saved?.id),
          persistReason: saved?.id ? undefined : demoPersistSkipReason(Boolean(adminClient)),
          title,
          input: workingInput,
          analysis,
          responses,
          usedFallback,
          humanReviewRequired: analysis.humanReviewRequired,
          publishDisclaimer:
            "Aucune réponse n'est publiée automatiquement sur Google, Facebook ou une autre plateforme.",
          futureConnections: ["Google Business Profile", "Facebook", "Tripadvisor", "Trustpilot"],
          quotas: {
            text: {
              used,
              limit,
              remaining: Math.max(0, limit - used),
            },
          },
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
      if (!admin) {
        attachRecordRpcScope(rpcArgs, { establishmentId, organizationId });
      }
      const { data, error } = await callRecordRpc(
        context.supabase,
        admin ? "record_admin_generation" : "record_generation",
        rpcArgs,
      );
      if (error) {
        if (idemKey) await guard.failIdempotent(idemKey);
        const classified = classifyRecordRpcError(
          error,
          "Enregistrement impossible. Aucun crédit n'a été validé.",
        );
        return NextResponse.json(
          { error: classified.error, code: classified.code },
          { status: classified.status },
        );
      }

      const recorded = data as { id?: string; used?: number; limit?: number; remaining?: number } | null;
      const payload = {
        kind: "avis" as const,
        id: recorded?.id ?? null,
        title,
        input: workingInput,
        analysis,
        responses,
        usedFallback,
        humanReviewRequired: analysis.humanReviewRequired,
        publishDisclaimer:
          "Aucune réponse n'est publiée automatiquement sur Google, Facebook ou une autre plateforme.",
        futureConnections: ["Google Business Profile", "Facebook", "Tripadvisor", "Trustpilot"],
        quotas: {
          text: {
            used: recorded?.used ?? used + 1,
            limit: recorded?.limit ?? limit,
            remaining: recorded?.remaining ?? Math.max(0, limit - used - 1),
          },
        },
      };
      if (idemKey) await guard.completeIdempotent(idemKey, 200, payload);
      return NextResponse.json(payload);
    }

    // Local
    const gate = assertToolCallable(context.localUser.plan, TOOL);
    if (!gate.ok) {
      if (idemKey) await guard.failIdempotent(idemKey);
      return NextResponse.json(
        { error: "L'assistant avis clients est inclus à partir de l'offre Premium." },
        { status: 403 },
      );
    }
    const demo = context.localUser.mode === "demo";
    const localConsume = shouldConsumeGenerationQuota({ demo });
    if (localConsume) {
      const quota = assertQuota(context.localUser.id);
      if ("error" in quota && quota.error) {
        if (idemKey) await guard.failIdempotent(idemKey);
        return NextResponse.json({ error: quota.error }, { status: 403 });
      }
    }

    const localShop = input.companyName || context.localUser.shopName;
    let result = buildFallbackAvisResult({
      review: input.review,
      companyName: localShop,
      rating: input.rating,
      customerName: input.customerName,
      sensitive: sensitive.sensitive,
      sensitiveReasons: sensitive.reasons,
    });
    if (!demo) {
      const ai = await callOpenAi(buildAvisGeneratePrompt(input, sensitive.reasons));
      if (!ai.ok) {
        if (idemKey) await guard.failIdempotent(idemKey);
        return NextResponse.json({ error: ai.error }, { status: ai.status });
      }
      const parsed = parseAvisGenerateResponse(ai.text);
      if (!parsed) {
        if (idemKey) await guard.failIdempotent(idemKey);
        return NextResponse.json(
          { error: "Réponse IA illisible. Aucun quota n'a été consommé." },
          { status: 502 },
        );
      }
      result = finalizeAvisGeneration({
        review: input.review,
        companyName: localShop,
        rating: input.rating,
        customerName: input.customerName,
        analysis: {
          ...parsed.analysis,
          sensitive: parsed.analysis.sensitive || sensitive.sensitive,
          sensitiveReasons: [
            ...new Set([...parsed.analysis.sensitiveReasons, ...sensitive.reasons]),
          ],
          humanReviewRequired: parsed.analysis.humanReviewRequired || sensitive.sensitive,
        },
        responses: parsed.responses,
      });
    }

    const title = `Avis ${input.platform} — ${result.analysis.sentiment}`.slice(0, 400);
    const content = serializeAvisContent({
      kind: "avis-assistant",
      version: 1,
      input,
      analysis: result.analysis,
      responses: result.responses,
      selectedResponseId: result.responses[0]?.id,
      editedResponse: result.responses[0]?.text,
    });

    if (!localConsume) {
      const account = publicUser(context.localUser);
      const saved = await saveDemoCreationLocal({
        userId: context.localUser.id,
        tool: TOOL,
        title,
        content,
      });
      const payload = {
        kind: "avis" as const,
        id: saved.id,
        persisted: true as const,
        title,
        input,
        analysis: result.analysis,
        responses: result.responses,
        humanReviewRequired: result.analysis.humanReviewRequired,
        publishDisclaimer:
          "Aucune réponse n'est publiée automatiquement sur Google, Facebook ou une autre plateforme.",
        quotas: { text: account.quotas.text },
      };
      if (idemKey) await guard.completeIdempotent(idemKey, 200, payload);
      return NextResponse.json(payload);
    }

    const updated = incrementUsage(context.localUser.id);
    const creation = addCreation({
      userId: context.localUser.id,
      tool: TOOL,
      title,
      content,
      demo: false,
    });
    const account = publicUser(updated!);
    const payload = {
      kind: "avis" as const,
      id: creation.id,
      title,
      input,
      analysis: result.analysis,
      responses: result.responses,
      humanReviewRequired: result.analysis.humanReviewRequired,
      publishDisclaimer:
        "Aucune réponse n'est publiée automatiquement sur Google, Facebook ou une autre plateforme.",
      quotas: { text: account.quotas.text },
    };
    if (idemKey) await guard.completeIdempotent(idemKey, 200, payload);
    return NextResponse.json(payload);
  } catch (error) {
    if (idemKey && guard) await guard.failIdempotent(idemKey).catch(() => undefined);
    console.error(error instanceof Error ? error.message : "avis_error");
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
