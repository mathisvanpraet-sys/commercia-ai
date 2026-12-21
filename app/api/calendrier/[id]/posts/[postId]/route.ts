import { randomUUID } from "crypto";
import {
  calendarFromCreationRow,
  deletePostInTables,
  loadCalendarFromTables,
  updateCreationJsonFallback,
  updatePostInTables,
} from "@/lib/calendar/repository";
import { parsePostPatch } from "@/lib/calendar/validate";
import { accountContext } from "@/lib/server/account-source";
import { ensureSupabaseAccount } from "@/lib/supabase/ensure-account";
import { NextResponse } from "next/server";

type Params = { params: Promise<{ id: string; postId: string }> };

function unauthorizedOrLocal(kind: "none" | "local" | "supabase") {
  if (kind === "none") {
    return NextResponse.json({ error: "Connectez-vous." }, { status: 401 });
  }
  return NextResponse.json({ error: "Compte Supabase requis." }, { status: 400 });
}

export async function PATCH(request: Request, { params }: Params) {
  const { id, postId } = await params;
  const body = await request.json().catch(() => null);
  const patch = parsePostPatch(body);
  if (!patch || Object.keys(patch).length === 0) {
    return NextResponse.json({ error: "Modification invalide." }, { status: 400 });
  }

  const context = await accountContext();
  if (context.kind !== "supabase") {
    return unauthorizedOrLocal(context.kind);
  }
  const loaded = await ensureSupabaseAccount(context.supabase, context.authUser);
  if ("error" in loaded) {
    return NextResponse.json({ error: loaded.error }, { status: loaded.status });
  }

  const fromTables = await loadCalendarFromTables(context.supabase, id, context.authUser.id);
  if (fromTables) {
    const { data, error } = await updatePostInTables(
      context.supabase,
      context.authUser.id,
      postId,
      patch,
      id,
    );
    if (error || !data) {
      return NextResponse.json({ error: "Publication introuvable." }, { status: 400 });
    }
    const calendar = await loadCalendarFromTables(context.supabase, id, context.authUser.id);
    return NextResponse.json({ calendar, debited: false });
  }

  // Fallback creations JSON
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
  const index = calendar.posts.findIndex((post) => post.id === postId);
  if (index < 0) {
    return NextResponse.json({ error: "Publication introuvable." }, { status: 404 });
  }
  calendar.posts[index] = { ...calendar.posts[index]!, ...patch };
  calendar.updatedAt = new Date().toISOString();
  const saved = await updateCreationJsonFallback({
    supabase: context.supabase,
    userId: context.authUser.id,
    creationId: id,
    calendar,
  });
  if (saved.error) {
    return NextResponse.json({ error: saved.error }, { status: 400 });
  }
  return NextResponse.json({ calendar, debited: false });
}

export async function DELETE(_request: Request, { params }: Params) {
  const { id, postId } = await params;
  const context = await accountContext();
  if (context.kind !== "supabase") {
    return unauthorizedOrLocal(context.kind);
  }
  const loaded = await ensureSupabaseAccount(context.supabase, context.authUser);
  if ("error" in loaded) {
    return NextResponse.json({ error: loaded.error }, { status: loaded.status });
  }

  const fromTables = await loadCalendarFromTables(context.supabase, id, context.authUser.id);
  if (fromTables) {
    const removed = await deletePostInTables(context.supabase, context.authUser.id, postId, id);
    if (removed.error) {
      return NextResponse.json({ error: "Suppression impossible." }, { status: 400 });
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
  calendar.posts = calendar.posts.filter((post) => post.id !== postId);
  const saved = await updateCreationJsonFallback({
    supabase: context.supabase,
    userId: context.authUser.id,
    creationId: id,
    calendar,
  });
  if (saved.error) {
    return NextResponse.json({ error: saved.error }, { status: 400 });
  }
  return NextResponse.json({ calendar, debited: false });
}

export async function POST(request: Request, { params }: Params) {
  const { id, postId } = await params;
  const body = await request.json().catch(() => null);
  const action = typeof body?.action === "string" ? body.action : "duplicate";
  if (action !== "duplicate") {
    return NextResponse.json({ error: "Action invalide." }, { status: 400 });
  }

  const context = await accountContext();
  if (context.kind !== "supabase") {
    return unauthorizedOrLocal(context.kind);
  }
  const loaded = await ensureSupabaseAccount(context.supabase, context.authUser);
  if ("error" in loaded) {
    return NextResponse.json({ error: loaded.error }, { status: loaded.status });
  }

  let calendar = await loadCalendarFromTables(context.supabase, id, context.authUser.id);
  let storage: "tables" | "creations" = "tables";
  if (!calendar) {
    storage = "creations";
    const { data } = await context.supabase
      .from("creations")
      .select("id, title, content, demo, created_at")
      .eq("id", id)
      .eq("user_id", context.authUser.id)
      .maybeSingle();
    calendar = data ? calendarFromCreationRow(data as never) : null;
  }
  if (!calendar) {
    return NextResponse.json({ error: "Calendrier introuvable." }, { status: 404 });
  }
  const source = calendar.posts.find((post) => post.id === postId);
  if (!source) {
    return NextResponse.json({ error: "Publication introuvable." }, { status: 404 });
  }

  const copy = {
    ...source,
    id: randomUUID(),
    subject: `${source.subject} (copie)`,
    status: "Idee" as const,
  };

  if (storage === "tables") {
    const maxDay = Math.max(...calendar.posts.map((post) => post.dayIndex), 0);
    const { error } = await context.supabase.from("marketing_posts").insert({
      id: copy.id,
      calendar_id: id,
      user_id: context.authUser.id,
      campaign_id: copy.campaignId,
      day_index: Math.min(31, maxDay + 1),
      post_date: copy.date,
      objective: copy.objective,
      content_type: copy.contentType,
      network: copy.network,
      subject: copy.subject,
      hook: copy.hook,
      body: copy.body,
      hashtags: copy.hashtags,
      suggested_time: copy.suggestedTime,
      visual_idea: copy.visualIdea,
      cta: copy.cta,
      status: copy.status,
    });
    if (error) {
      return NextResponse.json({ error: "Duplication impossible." }, { status: 400 });
    }
    calendar = await loadCalendarFromTables(context.supabase, id, context.authUser.id);
  } else {
    calendar.posts.push(copy);
    const saved = await updateCreationJsonFallback({
      supabase: context.supabase,
      userId: context.authUser.id,
      creationId: id,
      calendar,
    });
    if (saved.error) {
      return NextResponse.json({ error: saved.error }, { status: 400 });
    }
  }

  return NextResponse.json({ calendar, debited: false });
}
