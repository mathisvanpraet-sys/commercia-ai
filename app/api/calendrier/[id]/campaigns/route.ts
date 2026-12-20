import { randomUUID } from "crypto";
import {
  calendarFromCreationRow,
  insertCampaignInTables,
  loadCalendarFromTables,
  updateCreationJsonFallback,
} from "@/lib/calendar/repository";
import { parseCampaignInput } from "@/lib/calendar/validate";
import { accountContext } from "@/lib/server/account-source";
import { ensureSupabaseAccount } from "@/lib/supabase/ensure-account";
import { NextResponse } from "next/server";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  const { id } = await params;
  const body = await request.json().catch(() => null);
  const campaignInput = parseCampaignInput(body);
  if (!campaignInput) {
    return NextResponse.json({ error: "Campagne invalide (nom requis, dates cohérentes)." }, { status: 400 });
  }

  const context = await accountContext();
  if (context.kind !== "supabase") {
    return NextResponse.json({ error: "Compte Supabase requis." }, { status: 400 });
  }
  const loaded = await ensureSupabaseAccount(context.supabase, context.authUser);
  if ("error" in loaded) {
    return NextResponse.json({ error: loaded.error }, { status: loaded.status });
  }

  const fromTables = await loadCalendarFromTables(context.supabase, id, context.authUser.id);
  if (fromTables) {
    const inserted = await insertCampaignInTables({
      supabase: context.supabase,
      userId: context.authUser.id,
      calendarId: id,
      campaign: campaignInput,
    });
    if (inserted.error) {
      return NextResponse.json({ error: inserted.error.message }, { status: 400 });
    }
    const postIds = Array.isArray(body?.postIds)
      ? body.postIds.map((item: unknown) => String(item)).filter(Boolean)
      : [];
    if (postIds.length) {
      await context.supabase
        .from("marketing_posts")
        .update({ campaign_id: inserted.id, updated_at: new Date().toISOString() })
        .eq("calendar_id", id)
        .eq("user_id", context.authUser.id)
        .in("id", postIds);
    }
    const calendar = await loadCalendarFromTables(context.supabase, id, context.authUser.id);
    return NextResponse.json({ calendar, debited: false });
  }

  const { data } = await context.supabase
    .from("creations")
    .select("id, title, content, demo, created_at")
    .eq("id", id)
    .eq("user_id", context.authUser.id)
    .maybeSingle();
  const calendar = data ? calendarFromCreationRow(data as never) : null;
  if (!calendar) {
    return NextResponse.json({ error: "Calendrier introuvable." }, { status: 404 });
  }
  const campaignId = randomUUID();
  const postIds = Array.isArray(body?.postIds)
    ? body.postIds.map((item: unknown) => String(item)).filter(Boolean)
    : [];
  calendar.campaigns.push({
    id: campaignId,
    ...campaignInput,
    postIds,
  });
  for (const post of calendar.posts) {
    if (postIds.includes(post.id)) post.campaignId = campaignId;
  }
  await updateCreationJsonFallback({
    supabase: context.supabase,
    userId: context.authUser.id,
    creationId: id,
    calendar,
  });
  return NextResponse.json({ calendar, debited: false });
}
