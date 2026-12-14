import { assertToolCallable, TEXT_QUOTAS } from "@/lib/billing/plan-access";
import { planName } from "@/lib/catalog";
import {
  buildFallbackCalendarPosts,
  parseCalendarAiResponse,
} from "@/lib/calendar/parse";
import { buildCalendarPrompt } from "@/lib/calendar/prompt";
import {
  calendarFromCreationRow,
  calendarToCreationPayload,
  insertCalendarWithPosts,
  isMissingRelationError,
  listCalendarsFromTables,
  serializeCalendarCreation,
  serializeCalendarSummary,
} from "@/lib/calendar/repository";
import { parseCalendarBrief } from "@/lib/calendar/validate";
import { accountContext } from "@/lib/server/account-source";
import {
  addCreation,
  assertQuota,
  incrementUsage,
  publicUser,
} from "@/lib/server/store";
import { ensureSupabaseAccount } from "@/lib/supabase/ensure-account";
import { randomUUID } from "crypto";
import { NextResponse } from "next/server";

const TOOL = "calendrier";
const hits = new Map<string, number[]>();
const inFlight = new Set<string>();

function recentHits(userId: string) {
  const now = Date.now();
  const recent = (hits.get(userId) ?? []).filter((time) => now - time < 60_000);
  hits.set(userId, recent);
  return recent;
}

function tooFast(userId: string) {
  return recentHits(userId).length >= 6;
}

function noteHit(userId: string) {
  const recent = recentHits(userId);
  recent.push(Date.now());
  hits.set(userId, recent);
}

async function callOpenAiCalendar(prompt: string) {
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
        temperature: 0.6,
        max_output_tokens: 4500,
      }),
    });
  } catch {
    return { ok: false as const, error: "Impossible de joindre OpenAI.", status: 502 };
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    return {
      ok: false as const,
      error: "La génération du calendrier a échoué. Aucun quota n'a été consommé.",
      status: 502,
    };
  }
  const text =
    typeof data.output_text === "string"
      ? data.output_text
      : Array.isArray(data.output)
        ? data.output
            .flatMap((item: { content?: Array<{ text?: string }> }) => item.content ?? [])
            .map((part: { text?: string }) => part.text ?? "")
            .join("\n")
        : "";
  if (!text.trim()) {
    return { ok: false as const, error: "Réponse IA vide.", status: 502 };
  }
  return { ok: true as const, text };
}

export async function GET() {
  const context = await accountContext();
  if (context.kind === "none") {
    return NextResponse.json({ error: "Connectez-vous." }, { status: 401 });
  }

  if (context.kind === "local") {
    return NextResponse.json({ calendars: [], mode: "local" });
  }

  const loaded = await ensureSupabaseAccount(context.supabase, context.authUser);
  if ("error" in loaded) {
    return NextResponse.json({ error: loaded.error }, { status: loaded.status });
  }

  const listed = await listCalendarsFromTables(context.supabase, context.authUser.id);
  if (listed.error && isMissingRelationError(listed.error)) {
    const { data: creations } = await context.supabase
      .from("creations")
      .select("id, title, content, demo, created_at")
      .eq("user_id", context.authUser.id)
      .eq("tool", TOOL)
      .order("created_at", { ascending: false })
      .limit(20);
    const calendars = (creations ?? [])
      .map((row) => calendarFromCreationRow(row as never))
      .filter(Boolean)
      .map((calendar) => ({
        id: calendar!.id,
        title: calendar!.title,
        startDate: calendar!.brief.startDate,
        sector: calendar!.brief.sector,
        createdAt: calendar!.createdAt,
        storage: "creations",
      }));
    return NextResponse.json({
      calendars,
      tablesReady: false,
      sqlHint: "Appliquez supabase/add-marketing-calendar.sql pour le stockage dédié.",
    });
  }

  return NextResponse.json({
    calendars: listed.rows.map((row) => ({
      id: String(row.id),
      title: String(row.title),
      startDate: String(row.start_date),
      sector: String(row.sector ?? ""),
      createdAt: String(row.created_at),
      storage: "tables",
    })),
    tablesReady: true,
  });
}

export async function POST(request: Request) {
  let lockKey: string | null = null;
  try {
    const body = await request.json().catch(() => null);
    const brief = parseCalendarBrief(body?.brief);
    if (!brief) {
      return NextResponse.json(
        {
          error:
            "Complétez entreprise, secteur, au moins un réseau et une date de début (AAAA-MM-JJ).",
        },
        { status: 400 },
      );
    }

    const context = await accountContext();
    if (context.kind === "none") {
      return NextResponse.json({ error: "Connectez-vous pour générer un calendrier." }, { status: 401 });
    }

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
                  ? "Le calendrier marketing est inclus à partir de l'offre Pro."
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
      lockKey = `${userId}:calendrier`;
      if (inFlight.has(lockKey)) {
        return NextResponse.json({ error: "Génération déjà en cours." }, { status: 429 });
      }
      inFlight.add(lockKey);
      if (tooFast(userId)) {
        return NextResponse.json({ error: "Limite de génération atteinte. Patientez." }, { status: 429 });
      }

      const demo = forceDemo || account.mode === "demo";
      let posts = buildFallbackCalendarPosts(brief);
      let usedFallback = true;
      if (!demo) {
        const ai = await callOpenAiCalendar(buildCalendarPrompt(brief));
        if (!ai.ok) {
          return NextResponse.json({ error: ai.error }, { status: ai.status });
        }
        const parsed = parseCalendarAiResponse(ai.text, brief);
        if (parsed) {
          posts = parsed;
          usedFallback = false;
        }
      }

      const title = `Calendrier 30 j — ${brief.companyName}`.slice(0, 400);
      const tempCalendar = {
        id: randomUUID(),
        creationId: null as string | null,
        title,
        brief,
        posts,
        campaigns: [],
        demo,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const summaryContent = serializeCalendarSummary(tempCalendar);
      const { data: recorded, error: recordError } = await context.supabase.rpc("record_generation", {
        p_tool: TOOL,
        p_title: title,
        p_content: summaryContent,
        p_demo: demo,
      });
      if (recordError) {
        return NextResponse.json(
          { error: "Enregistrement impossible. Aucun crédit n'a été validé." },
          { status: 400 },
        );
      }
      const creationId =
        recorded && typeof recorded === "object" && "id" in recorded
          ? String((recorded as { id: string }).id)
          : null;

      const inserted = await insertCalendarWithPosts({
        supabase: context.supabase,
        userId,
        brief,
        posts,
        title,
        creationId,
        demo,
      });

      if (!inserted.ok && inserted.missingTables) {
        // Fallback: store full structured calendar in creations.content
        const full = serializeCalendarCreation(
          calendarToCreationPayload({ ...tempCalendar, creationId, id: creationId || tempCalendar.id }),
        );
        if (creationId && full.length <= 19000) {
          const { updateCreationJsonFallback } = await import("@/lib/calendar/repository");
          await updateCreationJsonFallback({
            supabase: context.supabase,
            userId,
            creationId,
            calendar: { ...tempCalendar, id: creationId, creationId },
          });
        }
        noteHit(userId);
        return NextResponse.json({
          calendar: { ...tempCalendar, id: creationId || tempCalendar.id, creationId },
          usedFallback,
          tablesReady: false,
          sqlHint: "Appliquez supabase/add-marketing-calendar.sql pour campagnes/édition SQL native.",
          quotas: {
            text: {
              used: used + 1,
              limit,
              remaining: Math.max(0, limit - used - 1),
            },
          },
        });
      }

      if (!inserted.ok) {
        return NextResponse.json({ error: inserted.error }, { status: 400 });
      }

      noteHit(userId);
      return NextResponse.json({
        calendar: inserted.calendar,
        usedFallback,
        tablesReady: true,
        quotas: {
          text: {
            used: used + 1,
            limit,
            remaining: Math.max(0, limit - used - 1),
          },
        },
      });
    }

    // Local
    const gate = assertToolCallable(context.localUser.plan, TOOL);
    if (!gate.ok) {
      return NextResponse.json(
        { error: "Le calendrier marketing est inclus à partir de l'offre Pro." },
        { status: 403 },
      );
    }
    const quota = assertQuota(context.localUser.id);
    if ("error" in quota && quota.error) {
      return NextResponse.json({ error: quota.error }, { status: 403 });
    }

    const demo = forceDemo || context.localUser.mode === "demo";
    let posts = buildFallbackCalendarPosts(brief);
    if (!demo) {
      const ai = await callOpenAiCalendar(buildCalendarPrompt(brief));
      if (ai.ok) {
        const parsed = parseCalendarAiResponse(ai.text, brief);
        if (parsed) posts = parsed;
      }
    }
    const title = `Calendrier 30 j — ${brief.companyName}`.slice(0, 400);
    const calendarId = randomUUID();
    const calendar = {
      id: calendarId,
      creationId: null as string | null,
      title,
      brief,
      posts,
      campaigns: [],
      demo,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const content = serializeCalendarCreation(calendarToCreationPayload(calendar));
    const updated = incrementUsage(context.localUser.id);
    const creation = addCreation({
      userId: context.localUser.id,
      tool: TOOL,
      title,
      content,
      demo,
    });
    calendar.creationId = creation.id;
    noteHit(context.localUser.id);
    const account = publicUser(updated!);
    return NextResponse.json({
      calendar,
      tablesReady: false,
      quotas: { text: account.quotas.text },
    });
  } finally {
    if (lockKey) inFlight.delete(lockKey);
  }
}
