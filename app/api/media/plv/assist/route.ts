import { assertToolCallable } from "@/lib/billing/plan-access";
import {
  buildImprovePrompt,
  buildProposePrompt,
  parseImproveResponse,
  parseProposeResponse,
} from "@/lib/plv/assist";
import { PLV_COPY_TONES, type PlvCopyTone } from "@/lib/plv/types";
import { parsePlvFields } from "@/lib/plv/validate";
import { accountContext } from "@/lib/server/account-source";
import { ensureSupabaseAccount } from "@/lib/supabase/ensure-account";
import { NextResponse } from "next/server";

const hits = new Map<string, number[]>();

function recentHits(userId: string) {
  const now = Date.now();
  const recent = (hits.get(userId) ?? []).filter((time) => now - time < 60_000);
  hits.set(userId, recent);
  return recent;
}

function tooFast(userId: string) {
  return recentHits(userId).length >= 12;
}

function noteHit(userId: string) {
  const recent = recentHits(userId);
  recent.push(Date.now());
  hits.set(userId, recent);
}

async function callChat(prompt: string) {
  const apiKey = process.env.OPENAI_API_KEY?.trim() ?? "";
  if (apiKey.length < 20) {
    return {
      ok: false as const,
      error: "Aucun fournisseur IA texte n'est configuré.",
      status: 503,
    };
  }

  let response: Response;
  try {
    response = await fetch("https://api.openai.com/v1/chat/completions", {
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
              "Tu aides des commerçants français à rédiger des affiches. Tu ne modifies jamais prix, dates, pourcentages ni conditions fournis. Réponds uniquement en JSON valide.",
          },
          { role: "user", content: prompt },
        ],
      }),
    });
  } catch {
    return { ok: false as const, error: "Impossible de joindre OpenAI.", status: 502 };
  }

  const data = (await response.json().catch(() => ({}))) as {
    choices?: Array<{ message?: { content?: string } }>;
    error?: { message?: string };
  };
  if (!response.ok) {
    return {
      ok: false as const,
      error: data.error?.message?.slice(0, 180) || "L'assistance texte a échoué.",
      status: response.status >= 400 && response.status < 600 ? response.status : 502,
    };
  }

  const content = data.choices?.[0]?.message?.content ?? "";
  if (!content.trim()) {
    return { ok: false as const, error: "Réponse IA vide.", status: 502 };
  }
  return { ok: true as const, content };
}

/**
 * Text assist for PLV (improve / propose).
 * Does NOT debit image quota. Plan + operational gate only.
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const action = typeof body?.action === "string" ? body.action.trim() : "";
  if (action !== "improve" && action !== "propose") {
    return NextResponse.json({ error: "Action invalide (improve|propose)." }, { status: 400 });
  }

  const context = await accountContext();
  if (context.kind === "none") {
    return NextResponse.json({ error: "Connectez-vous pour utiliser l'assistant." }, { status: 401 });
  }

  let userId = "";
  let plan: "free" | "premium" | "pro" | "business" = "free";
  let isAdmin = false;

  if (context.kind === "supabase") {
    const loaded = await ensureSupabaseAccount(context.supabase, context.authUser);
    if ("error" in loaded) {
      return NextResponse.json({ error: loaded.error }, { status: loaded.status });
    }
    userId = context.authUser.id;
    plan = loaded.account.plan;
    isAdmin = loaded.account.isAdmin === true;
  } else {
    userId = context.localUser.id;
    plan = context.localUser.plan;
  }

  if (!isAdmin) {
    const gate = assertToolCallable(plan, "plv");
    if (!gate.ok) {
      return NextResponse.json(
        {
          error:
            gate.reason === "plan"
              ? "L'assistant Affiches & PLV est inclus à partir de Premium."
              : "Cet outil n'est pas encore opérationnel.",
        },
        { status: gate.reason === "not_operational" ? 503 : 403 },
      );
    }
  }

  if (tooFast(userId)) {
    return NextResponse.json(
      { error: "Limite d'assistance atteinte (12/min). Réessayez dans un instant." },
      { status: 429 },
    );
  }

  if (action === "improve") {
    const text = typeof body?.text === "string" ? body.text.trim() : "";
    if (!text || text.length > 800) {
      return NextResponse.json({ error: "Texte à améliorer invalide." }, { status: 400 });
    }
    const toneRaw = typeof body?.tone === "string" ? body.tone.trim() : "Commercial";
    const tone = (PLV_COPY_TONES as readonly string[]).includes(toneRaw)
      ? (toneRaw as PlvCopyTone)
      : "Commercial";

    const fields = parsePlvFields({
      ...(body?.fields && typeof body.fields === "object" ? body.fields : {}),
      support: body?.fields?.support ?? "Affiche promotionnelle",
      format: body?.fields?.format ?? "A3 portrait",
      style: body?.fields?.style ?? "Commercial",
      primaryColor: body?.fields?.primaryColor ?? "#0f172a",
      secondaryColor: body?.fields?.secondaryColor ?? "#38bdf8",
      productName: body?.fields?.productName || text.slice(0, 80),
      adCopy: body?.fields?.adCopy || text,
    });
    if (!fields) {
      return NextResponse.json(
        { error: "Contexte affiche incomplet pour améliorer le texte." },
        { status: 400 },
      );
    }

    const prompt = buildImprovePrompt({ text, tone, fields });
    const result = await callChat(prompt);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    const parsed = parseImproveResponse(result.content);
    if (!parsed) {
      return NextResponse.json({ error: "Réponse IA illisible. Réessayez." }, { status: 502 });
    }
    noteHit(userId);
    return NextResponse.json({
      kind: "plv-improve",
      ...parsed,
      debitedImage: false,
    });
  }

  // propose
  const brief = typeof body?.brief === "string" ? body.brief.trim() : "";
  if (!brief || brief.length > 900) {
    return NextResponse.json({ error: "Brief invalide." }, { status: 400 });
  }
  const partial = (body?.fields && typeof body.fields === "object" ? body.fields : {}) as Record<
    string,
    string
  >;
  const prompt = buildProposePrompt({ brief, fields: partial });
  const result = await callChat(prompt);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  const parsed = parseProposeResponse(result.content);
  if (!parsed) {
    return NextResponse.json({ error: "Proposition IA illisible. Réessayez." }, { status: 502 });
  }
  noteHit(userId);
  return NextResponse.json({
    kind: "plv-propose",
    suggestion: parsed,
    debitedImage: false,
  });
}
