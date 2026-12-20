import { openaiFetch } from "@/lib/ai/openai-gateway";
import { mustSimulateAiProvider } from "@/lib/ai/runtime";
import { shouldConsumeGenerationQuota } from "@/lib/billing/demo-quota";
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
import { randomUUID } from "crypto";
import { NextResponse } from "next/server";

const TOOL = "calendrier";

async function callOpenAiCalendar(prompt: string) {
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
  if (listed.error && !isMissingRelationError(listed.error)) {
    return NextResponse.json({ error: "Lecture des calendriers impossible." }, { status: 500 });
  }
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
  let guard: ReturnType<typeof createRequestGuard> | null = null;
  let idemKey: string | null = null;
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

    const userId = context.kind === "supabase" ? context.authUser.id : context.localUser.id;
    guard = createRequestGuard({
      userId,
      supabase: context.kind === "supabase" ? context.supabase : null,
    });
    lockKey = "calendrier";
    idemKey = readIdempotencyKey(request);

    if (idemKey) {
      const begun = await guard.beginIdempotent(idemKey, "calendrier:generate");
      if (begun.state === "in_progress") {
        return NextResponse.json({ error: "Génération déjà en cours." }, { status: 429 });
      }
      if (begun.state === "done") {
        return NextResponse.json(begun.responseBody, { status: begun.responseStatus });
      }
    }

    const locked = await guard.acquireLock(lockKey);
    if (!locked) {
      if (idemKey) await guard.failIdempotent(idemKey);
      return NextResponse.json({ error: "Génération déjà en cours." }, { status: 429 });
    }

    const rateOk = await guard.claimRateLimit("calendrier:generate", 6, 60);
    if (!rateOk) {
      if (idemKey) await guard.failIdempotent(idemKey);
      return NextResponse.json({ error: "Limite de génération atteinte. Patientez." }, { status: 429 });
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
                  ? "Le calendrier marketing est inclus à partir de l'offre Pro."
                  : "Cet outil n'est pas encore opérationnel.",
            },
            { status: gate.reason === "not_operational" ? 503 : 403 },
          );
        }
      }

      const adminClient = createSupabaseAdminClient();
      let establishmentId: string | null = parseEstablishmentId(body);
      let workingBrief = { ...brief };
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
        if (loadedEst.establishment) {
          if (!workingBrief.companyName?.trim()) {
            workingBrief = { ...workingBrief, companyName: loadedEst.establishment.name };
          }
          if (!workingBrief.sector?.trim() && loadedEst.establishment.sector) {
            workingBrief = { ...workingBrief, sector: loadedEst.establishment.sector };
          }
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

      let posts = buildFallbackCalendarPosts(workingBrief);
      let usedFallback = true;
      if (!demo) {
        const ai = await callOpenAiCalendar(buildCalendarPrompt(workingBrief));
        if (!ai.ok) {
          if (idemKey) await guard.failIdempotent(idemKey);
          return NextResponse.json({ error: ai.error }, { status: ai.status });
        }
        const parsed = parseCalendarAiResponse(ai.text, workingBrief);
        if (!parsed) {
          if (idemKey) await guard.failIdempotent(idemKey);
          return NextResponse.json(
            { error: "Réponse IA illisible. Aucun quota n'a été consommé." },
            { status: 502 },
          );
        }
        posts = parsed;
        usedFallback = false;
      }

      const title = `Calendrier 30 j — ${workingBrief.companyName}`.slice(0, 400);
      const tempCalendar = {
        id: randomUUID(),
        creationId: null as string | null,
        title,
        brief: workingBrief,
        posts,
        campaigns: [],
        demo,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      if (!consumeQuota) {
        const saved = await saveDemoCreationSupabase(
          {
            userId,
            tool: TOOL,
            title,
            content: serializeCalendarSummary(tempCalendar),
          },
          { admin: adminClient },
        );
        const demoPayload = {
          calendar: {
            ...tempCalendar,
            id: saved?.id || tempCalendar.id,
            creationId: saved?.id ?? null,
          },
          usedFallback,
          tablesReady: false,
          persisted: Boolean(saved?.id),
          persistReason: saved?.id ? undefined : demoPersistSkipReason(Boolean(adminClient)),
          quotas: {
            text: {
              used,
              limit,
              remaining: Math.max(0, limit - used),
            },
          },
        };
        if (idemKey) await guard.completeIdempotent(idemKey, 200, demoPayload);
        return NextResponse.json(demoPayload);
      }

      const summaryContent = serializeCalendarSummary(tempCalendar);
      const rpcArgs: Record<string, unknown> = {
        p_tool: TOOL,
        p_title: title,
        p_content: summaryContent,
        p_demo: false,
      };
      if (!admin) {
        attachRecordRpcScope(rpcArgs, { establishmentId, organizationId });
      }
      const { data: recorded, error: recordError } = await callRecordRpc(
        context.supabase,
        admin ? "record_admin_generation" : "record_generation",
        rpcArgs,
      );
      if (recordError) {
        if (idemKey) await guard.failIdempotent(idemKey);
        const classified = classifyRecordRpcError(
          recordError,
          "Enregistrement impossible. Aucun crédit n'a été validé.",
        );
        return NextResponse.json(
          { error: classified.error, code: classified.code },
          { status: classified.status },
        );
      }
      const creationId =
        recorded && typeof recorded === "object" && "id" in recorded
          ? String((recorded as { id: string }).id)
          : null;

      const inserted = await insertCalendarWithPosts({
        supabase: context.supabase,
        userId,
        brief: workingBrief,
        posts,
        title,
        creationId,
        demo: false,
      });

      if (!inserted.ok) {
        // Keep the creation usable via JSON so a successful debit is not wasted.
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
        const fallbackPayload = {
          calendar: { ...tempCalendar, id: creationId || tempCalendar.id, creationId },
          usedFallback,
          tablesReady: false,
          sqlHint: inserted.missingTables
            ? "Appliquez supabase/add-marketing-calendar.sql pour campagnes/édition SQL native."
            : "Calendrier enregistré dans vos créations (tables dédiées indisponibles pour cette écriture).",
          quotas: {
            text: {
              used: used + 1,
              limit,
              remaining: Math.max(0, limit - used - 1),
            },
          },
        };
        if (idemKey) await guard.completeIdempotent(idemKey, 200, fallbackPayload);
        return NextResponse.json(fallbackPayload);
      }

      const okPayload = {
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
      };
      if (idemKey) await guard.completeIdempotent(idemKey, 200, okPayload);
      return NextResponse.json(okPayload);
    }

    // Local
    const gate = assertToolCallable(context.localUser.plan, TOOL);
    if (!gate.ok) {
      if (idemKey) await guard.failIdempotent(idemKey);
      return NextResponse.json(
        { error: "Le calendrier marketing est inclus à partir de l'offre Pro." },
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

    let posts = buildFallbackCalendarPosts(brief);
    if (!demo) {
      const ai = await callOpenAiCalendar(buildCalendarPrompt(brief));
      if (!ai.ok) {
        if (idemKey) await guard.failIdempotent(idemKey);
        return NextResponse.json({ error: ai.error }, { status: ai.status });
      }
      const parsed = parseCalendarAiResponse(ai.text, brief);
      if (!parsed) {
        if (idemKey) await guard.failIdempotent(idemKey);
        return NextResponse.json(
          { error: "Réponse IA illisible. Aucun quota n'a été consommé." },
          { status: 502 },
        );
      }
      posts = parsed;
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

    if (!localConsume) {
      const account = publicUser(context.localUser);
      const saved = await saveDemoCreationLocal({
        userId: context.localUser.id,
        tool: TOOL,
        title,
        content: serializeCalendarSummary(calendar),
      });
      calendar.creationId = saved.id;
      const demoLocalPayload = {
        calendar,
        tablesReady: false,
        persisted: true as const,
        quotas: { text: account.quotas.text },
      };
      if (idemKey) await guard.completeIdempotent(idemKey, 200, demoLocalPayload);
      return NextResponse.json(demoLocalPayload);
    }

    const content = serializeCalendarCreation(calendarToCreationPayload(calendar));
    const updated = incrementUsage(context.localUser.id);
    const creation = addCreation({
      userId: context.localUser.id,
      tool: TOOL,
      title,
      content,
      demo: false,
    });
    calendar.creationId = creation.id;
    const account = publicUser(updated!);
    const localPayload = {
      calendar,
      tablesReady: false,
      quotas: { text: account.quotas.text },
    };
    if (idemKey) await guard.completeIdempotent(idemKey, 200, localPayload);
    return NextResponse.json(localPayload);
  } catch (error) {
    if (idemKey && guard) await guard.failIdempotent(idemKey).catch(() => undefined);
    console.error(error instanceof Error ? error.message : "calendrier_error");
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
