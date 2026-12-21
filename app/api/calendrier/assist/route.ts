import { openaiFetch } from "@/lib/ai/openai-gateway";
import { mustSimulateAiProvider } from "@/lib/ai/runtime";
import { assertToolCallable } from "@/lib/billing/plan-access";
import { buildCalendarAssistPrompt } from "@/lib/calendar/prompt";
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

async function callChat(prompt: string) {
  const apiKey = process.env.OPENAI_API_KEY?.trim() ?? "";
  if (!mustSimulateAiProvider() && apiKey.length < 20) {
    return { ok: false as const, error: "Aucune clé OpenAI configurée.", status: 503 };
  }
  const response = await openaiFetch("/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "gpt-4.1-mini",
      temperature: 0.5,
      messages: [
        {
          role: "system",
          content:
            "Assistant marketing pour commerces français. N'invente pas de prix, dates promo ou faits produit. Réponds en JSON.",
        },
        { role: "user", content: prompt },
      ],
    }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    return { ok: false as const, error: "Assistance indisponible.", status: 502 };
  }
  const content = data.choices?.[0]?.message?.content ?? "";
  if (!content.trim()) {
    return { ok: false as const, error: "Réponse vide.", status: 502 };
  }
  return { ok: true as const, content };
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const action = typeof body?.action === "string" ? body.action : "";
  if (!["improve", "ideas", "hashtags", "audit"].includes(action)) {
    return NextResponse.json({ error: "Action invalide." }, { status: 400 });
  }

  const context = await accountContext();
  if (context.kind === "none") {
    return NextResponse.json({ error: "Connectez-vous." }, { status: 401 });
  }

  let userId = "";
  let plan: "free" | "premium" | "pro" | "business" = "free";
  let isAdmin = false;
  let demo = false;
  if (context.kind === "supabase") {
    const loaded = await ensureSupabaseAccount(context.supabase, context.authUser);
    if ("error" in loaded) {
      return NextResponse.json({ error: loaded.error }, { status: loaded.status });
    }
    if (!isEmailVerifiedForPaidAction(loaded.account)) {
      return NextResponse.json({ error: EMAIL_UNVERIFIED_ERROR }, { status: 403 });
    }
    userId = context.authUser.id;
    plan = loaded.account.plan;
    isAdmin = loaded.account.isAdmin === true;
    demo = !isAdmin && loaded.account.mode === "demo";
    const orgGate = await gateOrgGeneration({
      adminClient: createSupabaseAdminClient(),
      userId,
      account: loaded.account,
    });
    if (!orgGate.ok) {
      return NextResponse.json({ error: orgGate.error }, { status: orgGate.status });
    }
  } else {
    userId = context.localUser.id;
    plan = context.localUser.plan;
    demo = context.localUser.mode === "demo";
  }

  if (!isAdmin) {
    const gate = assertToolCallable(plan, "calendrier");
    if (!gate.ok) {
      return NextResponse.json(
        { error: "Assistant calendrier réservé aux offres Pro et Business." },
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
    allowed = await guard.claimRateLimit("calendrier:assist", 12, 60);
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
    return NextResponse.json({ error: "Limite d'assistance (12/min)." }, { status: 429 });
  }

  if (demo) {
    return NextResponse.json({
      action,
      result: {
        notes: "Proposition locale de démonstration. Aucun appel IA, aucun crédit consommé.",
        ideas: ["Mettre en avant un produit réel du commerce", "Inviter à passer en magasin"],
        hashtags: ["#commerce", "#local"],
      },
      demo: true,
      debitedImage: false,
      debitedText: false,
    });
  }

  const prompt = buildCalendarAssistPrompt({
    action: action as "improve" | "ideas" | "hashtags" | "audit",
    sector: typeof body?.sector === "string" ? body.sector : "Commerce",
    text: typeof body?.text === "string" ? body.text : "",
    postsSummary: typeof body?.postsSummary === "string" ? body.postsSummary : "",
  });
  const result = await callChat(prompt);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  let parsed: unknown = null;
  try {
    const match = result.content.match(/\{[\s\S]*\}/);
    parsed = match ? JSON.parse(match[0]) : null;
  } catch {
    parsed = null;
  }
  if (!parsed) {
    return NextResponse.json({ error: "Réponse IA illisible." }, { status: 502 });
  }

  return NextResponse.json({ action, result: parsed, debitedImage: false, debitedText: false });
}
