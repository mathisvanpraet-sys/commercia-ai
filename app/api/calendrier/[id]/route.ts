import {
  calendarFromCreationRow,
  loadCalendarFromTables,
} from "@/lib/calendar/repository";
import { accountContext } from "@/lib/server/account-source";
import { ensureSupabaseAccount } from "@/lib/supabase/ensure-account";
import { NextResponse } from "next/server";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  const { id } = await params;
  const context = await accountContext();
  if (context.kind === "none") {
    return NextResponse.json({ error: "Connectez-vous." }, { status: 401 });
  }
  if (context.kind === "local") {
    return NextResponse.json({ error: "Calendrier local: rechargez depuis la génération." }, { status: 404 });
  }

  const loaded = await ensureSupabaseAccount(context.supabase, context.authUser);
  if ("error" in loaded) {
    return NextResponse.json({ error: loaded.error }, { status: loaded.status });
  }

  const fromTables = await loadCalendarFromTables(context.supabase, id, context.authUser.id);
  if (fromTables) {
    return NextResponse.json({ calendar: fromTables, tablesReady: true });
  }

  const { data } = await context.supabase
    .from("creations")
    .select("id, title, content, demo, created_at")
    .eq("id", id)
    .eq("user_id", context.authUser.id)
    .eq("tool", "calendrier")
    .maybeSingle();

  if (!data) {
    return NextResponse.json({ error: "Calendrier introuvable." }, { status: 404 });
  }
  const calendar = calendarFromCreationRow(data as never);
  if (!calendar) {
    return NextResponse.json({ error: "Contenu calendrier illisible." }, { status: 400 });
  }
  return NextResponse.json({ calendar, tablesReady: false });
}

export async function DELETE(_request: Request, { params }: Params) {
  const { id } = await params;
  const context = await accountContext();
  if (context.kind === "none") {
    return NextResponse.json({ error: "Connectez-vous." }, { status: 401 });
  }
  if (context.kind !== "supabase") {
    return NextResponse.json({ error: "Suppression disponible sur compte Supabase." }, { status: 400 });
  }
  const loaded = await ensureSupabaseAccount(context.supabase, context.authUser);
  if ("error" in loaded) {
    return NextResponse.json({ error: loaded.error }, { status: loaded.status });
  }

  const tables = await context.supabase
    .from("marketing_calendars")
    .delete()
    .eq("id", id)
    .eq("user_id", context.authUser.id);
  const creations = await context.supabase
    .from("creations")
    .delete()
    .eq("id", id)
    .eq("user_id", context.authUser.id)
    .eq("tool", "calendrier");
  if (tables.error && creations.error) {
    return NextResponse.json({ error: "Suppression impossible." }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
