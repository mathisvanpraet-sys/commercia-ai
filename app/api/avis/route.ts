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
import { accountContext } from "@/lib/server/account-source";
import {
  addCreation,
  assertQuota,
  incrementUsage,
  publicUser,
} from "@/lib/server/store";
import { ensureSupabaseAccount } from "@/lib/supabase/ensure-account";
import { NextResponse } from "next/server";

const TOOL = "avis";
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

function noteHit(userId: string) {
  const recent = recentHits(userId);
  recent.push(Date.now());
  hits.set(userId, recent);
}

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
  if (apiKey.length < 20) {
    return { ok: false as const, error: "Aucune clé OpenAI configurée.", status: 503 };
  }
  let response: Response;
  try {
    response = await fetch("https://api.openai.com/v1/responses", {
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

    const forceDemo = body?.demo === true;

    if (context.kind === "supabase") {
      const loaded = await ensureSupabaseAccount(context.supabase, context.authUser);
      if ("error" in loaded) {
        return NextResponse.json({ error: loaded.error }, { status: loaded.status });
      }
      const account = loaded.account;
      const admin = account.isAdmin === true;
      if (!admin) {
        const gate = assertToolCallable(account.plan, TOOL);
        if (!gate.ok) {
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

      const used = account.used ?? 0;
      const limit = account.limit ?? TEXT_QUOTAS[account.plan];
      if (used >= limit) {
        return NextResponse.json(
          { error: `Vous avez utilisé vos ${limit} générations de l'offre ${planName(account.plan)} ce mois-ci.` },
          { status: 403 },
        );
      }

      const userId = context.authUser.id;
      lockKey = `${userId}:avis`;
      if (inFlight.has(lockKey)) {
        return NextResponse.json({ error: "Une analyse est déjà en cours." }, { status: 429 });
      }
      inFlight.add(lockKey);
      if (tooFast(userId)) {
        return NextResponse.json({ error: "Limite atteinte. Patientez une minute." }, { status: 429 });
      }

      const demo = forceDemo || account.mode === "demo";
      const shopName = input.companyName || account.shopName || "";
      const fallback = buildFallbackAvisResult({
        review: input.review,
        companyName: shopName,
        rating: input.rating,
        customerName: input.customerName,
        sensitive: sensitive.sensitive,
        sensitiveReasons: sensitive.reasons,
      });
      let analysis = fallback.analysis;
      let responses = fallback.responses;
      let usedFallback = true;

      if (!demo) {
        const ai = await callOpenAi(buildAvisGeneratePrompt(input, sensitive.reasons));
        if (!ai.ok) {
          return NextResponse.json({ error: ai.error }, { status: ai.status });
        }
        const parsed = parseAvisGenerateResponse(ai.text);
        if (parsed) {
          const finalized = finalizeAvisGeneration({
            review: input.review,
            companyName: shopName,
            rating: input.rating,
            customerName: input.customerName,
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
      }

      const title = `Avis ${input.platform} — ${analysis.sentiment}`.slice(0, 400);
      const content = serializeAvisContent({
        kind: "avis-assistant",
        version: 1,
        input: {
          ...input,
          companyName: input.companyName || account.shopName || "",
        },
        analysis,
        responses,
        selectedResponseId: responses[0]?.id,
        editedResponse: responses[0]?.text,
      });

      if (content.length > 19000) {
        return NextResponse.json({ error: "Résultat trop volumineux." }, { status: 400 });
      }

      const { data, error } = await context.supabase.rpc("record_generation", {
        p_tool: TOOL,
        p_title: title,
        p_content: content,
        p_demo: demo,
      });
      if (error) {
        return NextResponse.json(
          { error: "Enregistrement impossible. Aucun crédit n'a été validé." },
          { status: 400 },
        );
      }

      noteHit(userId);
      const recorded = data as { id?: string; used?: number; limit?: number; remaining?: number } | null;
      return NextResponse.json({
        kind: "avis",
        id: recorded?.id ?? null,
        title,
        input,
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
      });
    }

    // Local
    const gate = assertToolCallable(context.localUser.plan, TOOL);
    if (!gate.ok) {
      return NextResponse.json(
        { error: "L'assistant avis clients est inclus à partir de l'offre Premium." },
        { status: 403 },
      );
    }
    const quota = assertQuota(context.localUser.id);
    if ("error" in quota && quota.error) {
      return NextResponse.json({ error: quota.error }, { status: 403 });
    }

    const demo = forceDemo || context.localUser.mode === "demo";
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
      if (ai.ok) {
        const parsed = parseAvisGenerateResponse(ai.text);
        if (parsed) {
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
      }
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
    const updated = incrementUsage(context.localUser.id);
    const creation = addCreation({
      userId: context.localUser.id,
      tool: TOOL,
      title,
      content,
      demo,
    });
    noteHit(context.localUser.id);
    const account = publicUser(updated!);
    return NextResponse.json({
      kind: "avis",
      id: creation.id,
      title,
      input,
      analysis: result.analysis,
      responses: result.responses,
      humanReviewRequired: result.analysis.humanReviewRequired,
      publishDisclaimer:
        "Aucune réponse n'est publiée automatiquement sur Google, Facebook ou une autre plateforme.",
      quotas: { text: account.quotas.text },
    });
  } finally {
    if (lockKey) inFlight.delete(lockKey);
  }
}
