import { openaiFetch } from "@/lib/ai/openai-gateway";
import { mustSimulateAiProvider } from "@/lib/ai/runtime";
import { assertToolCallable } from "@/lib/billing/plan-access";
import { parseAssistImproved } from "@/lib/avis/parse";
import { buildAvisAssistPrompt } from "@/lib/avis/prompt";
import { detectSensitiveSituations } from "@/lib/avis/sensitive";
import { AVIS_ASSIST_ACTIONS, type AvisAssistAction } from "@/lib/avis/types";
import { accountContext } from "@/lib/server/account-source";
import {
  EMAIL_UNVERIFIED_ERROR,
  isEmailVerifiedForPaidAction,
} from "@/lib/server/email-verified";
import { createRequestGuard, isRequestGuardUnavailable } from "@/lib/server/request-guard";
import { gateOrgGeneration } from "@/lib/server/org-generation-gate";
import { createSupabaseAdminClient } from "@/lib/server/supabase-admin";
import { ensureSupabaseAccount } from "@/lib/supabase/ensure-account";
import { NextResponse } from "next/server";

const TOOL = "avis";

function scrub(value: unknown, max: number) {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001F]/g, " ").trim().slice(0, max);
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

function applyLocalAssist(action: AvisAssistAction, text: string, sector: string, language: string) {
  const cleaned = text.replace(/\s+/g, " ").trim();
  switch (action) {
    case "shorten":
      return cleaned.length > 220 ? `${cleaned.slice(0, 210).replace(/\s+\S*$/, "")}…` : cleaned;
    case "warmer":
      return cleaned.includes("Merci")
        ? cleaned
        : `Merci pour votre message. ${cleaned}`;
    case "more_professional":
      return cleaned
        .replace(/\b(super|génial|trop cool)\b/gi, "excellent")
        .replace(/!+/g, ".");
    case "dedupe":
      return cleaned
        .split(/(?<=[.!?])\s+/)
        .filter((sentence, index, all) => all.findIndex((item) => item === sentence) === index)
        .join(" ");
    case "adapt_sector":
      return sector
        ? `${cleaned}${cleaned.endsWith(".") ? "" : "."} Nous restons à votre disposition pour votre prochaine visite ${sector.toLowerCase()}.`
        : cleaned;
    case "translate":
      return `[${language.slice(0, 12)}] ${cleaned}`;
    case "regenerate":
      return `${cleaned} Nous restons disponibles pour en discuter si besoin.`;
    case "correct":
    case "improve":
    default:
      return cleaned
        .replace(/\s+,/g, ",")
        .replace(/\s+\./g, ".")
        .replace(/\s{2,}/g, " ");
  }
}

/**
 * Improve / transform a draft reply. No quota debit (assist-only).
 * Always returns a proposal — client must accept before applying.
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const actionRaw = scrub(body?.action, 40);
  const action = (AVIS_ASSIST_ACTIONS as readonly string[]).includes(actionRaw)
    ? (actionRaw as AvisAssistAction)
    : null;
  const draft = scrub(body?.draft, 2500);
  const sector = scrub(body?.sector, 80);
  const review = scrub(body?.review, 2000);
  const language = scrub(body?.language, 40) || "anglais";

  if (!action || draft.length < 8) {
    return NextResponse.json(
      { error: "Indiquez une action valide et une réponse d'au moins 8 caractères." },
      { status: 400 },
    );
  }

  const context = await accountContext();
  if (context.kind === "none") {
    return NextResponse.json({ error: "Connectez-vous pour améliorer une réponse." }, { status: 401 });
  }

  const sensitive = detectSensitiveSituations([draft, review].filter(Boolean).join("\n"));

  let plan: string;
  let userId: string;
  let demo: boolean;

  if (context.kind === "supabase") {
    const loaded = await ensureSupabaseAccount(context.supabase, context.authUser);
    if ("error" in loaded) {
      return NextResponse.json({ error: loaded.error }, { status: loaded.status });
    }
    if (!isEmailVerifiedForPaidAction(loaded.account)) {
      return NextResponse.json({ error: EMAIL_UNVERIFIED_ERROR }, { status: 403 });
    }
    plan = loaded.account.plan;
    userId = context.authUser.id;
    demo = loaded.account.mode === "demo";
    if (loaded.account.isAdmin !== true) {
      const gate = assertToolCallable(loaded.account.plan, TOOL);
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
    const orgGate = await gateOrgGeneration({
      adminClient: createSupabaseAdminClient(),
      userId,
      account: loaded.account,
    });
    if (!orgGate.ok) {
      return NextResponse.json({ error: orgGate.error }, { status: orgGate.status });
    }
  } else {
    plan = context.localUser.plan;
    userId = context.localUser.id;
    demo = context.localUser.mode === "demo";
    const gate = assertToolCallable(context.localUser.plan, TOOL);
    if (!gate.ok) {
      return NextResponse.json(
        { error: "L'assistant avis clients est inclus à partir de l'offre Premium." },
        { status: 403 },
      );
    }
  }

  const guard = createRequestGuard({
    userId,
    supabase: context.kind === "supabase" ? context.supabase : null,
  });
  let allowed = false;
  try {
    allowed = await guard.claimRateLimit("avis:assist", 20, 60);
  } catch (error) {
    if (isRequestGuardUnavailable(error)) {
      return NextResponse.json(
        { error: "La limitation de débit persistante n'est pas disponible. Réessayez plus tard." },
        { status: 503 },
      );
    }
    throw error;
  }
  if (!allowed) {
    return NextResponse.json({ error: "Limite atteinte. Patientez une minute." }, { status: 429 });
  }

  let proposal = applyLocalAssist(action, draft, sector, language);
  let notes = "Proposition locale.";
  let usedFallback = true;

  if (!demo) {
    const apiKey = process.env.OPENAI_API_KEY?.trim() ?? "";
    if (mustSimulateAiProvider() || apiKey.length >= 20) {
      try {
        const response = await openaiFetch("/v1/responses", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: "gpt-4.1-mini",
            input: buildAvisAssistPrompt({
              action,
              draft,
              sector,
              review,
              language,
              sensitiveReasons: sensitive.reasons,
            }),
            temperature: 0.45,
            max_output_tokens: 900,
          }),
        });
        const data = await response.json().catch(() => ({}));
        if (response.ok) {
          const text = extractOutputText(data);
          const parsed = text ? parseAssistImproved(text) : null;
          if (parsed) {
            proposal = parsed.improved;
            notes = parsed.notes || "Proposition IA.";
            usedFallback = false;
          } else if (text) {
            proposal = text.slice(0, 2500);
            usedFallback = false;
          }
        }
      } catch {
        // keep local assist
      }
    }
  }

  return NextResponse.json({
    kind: "avis-assist",
    action,
    proposal,
    notes,
    usedFallback,
    applyRequired: true,
    sensitive: sensitive.sensitive,
    sensitiveReasons: sensitive.reasons,
    humanReviewRequired: sensitive.sensitive,
    plan,
  });
}
