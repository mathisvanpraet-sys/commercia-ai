import { randomUUID } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseAdminClient } from "../server/supabase-admin.ts";
import { isMissingNamedRelation } from "../sql/missing-relation.ts";
import {
  calendarToCreationPayload,
  parseCalendarCreation,
  serializeCalendarCreation,
  serializeCalendarSummary,
} from "./content.ts";
import type {
  CalendarBrief,
  MarketingCalendar,
  MarketingCampaign,
  MarketingPost,
} from "./types.ts";

function mapPostRow(row: Record<string, unknown>): MarketingPost {
  return {
    id: String(row.id),
    dayIndex: Number(row.day_index),
    date: String(row.post_date),
    objective: String(row.objective ?? ""),
    contentType: String(row.content_type ?? "Conseil"),
    network: String(row.network ?? "Instagram"),
    subject: String(row.subject ?? ""),
    hook: String(row.hook ?? ""),
    body: String(row.body ?? ""),
    hashtags: String(row.hashtags ?? ""),
    suggestedTime: String(row.suggested_time ?? "10:00"),
    visualIdea: String(row.visual_idea ?? ""),
    cta: String(row.cta ?? ""),
    status: (String(row.status ?? "Idee") as MarketingPost["status"]),
    campaignId: row.campaign_id ? String(row.campaign_id) : null,
  };
}

function mapCampaignRow(row: Record<string, unknown>, posts: MarketingPost[]): MarketingCampaign {
  const id = String(row.id);
  return {
    id,
    name: String(row.name ?? ""),
    description: String(row.description ?? ""),
    startDate: row.start_date ? String(row.start_date) : "",
    endDate: row.end_date ? String(row.end_date) : "",
    objective: String(row.objective ?? ""),
    networks: Array.isArray(row.networks) ? row.networks.map(String) : [],
    status: (String(row.status ?? "Idee") as MarketingCampaign["status"]),
    postIds: posts.filter((post) => post.campaignId === id).map((post) => post.id),
  };
}

export function isMissingRelationError(
  error: { message?: string; code?: string; details?: string; hint?: string } | null,
) {
  return (
    isMissingNamedRelation(error, "marketing_calendars") ||
    isMissingNamedRelation(error, "marketing_posts") ||
    isMissingNamedRelation(error, "marketing_campaigns")
  );
}

export async function loadCalendarFromTables(
  supabase: SupabaseClient,
  calendarId: string,
  userId: string,
): Promise<MarketingCalendar | null> {
  const { data: calendar, error } = await supabase
    .from("marketing_calendars")
    .select("*")
    .eq("id", calendarId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error || !calendar) return null;

  const { data: postRows } = await supabase
    .from("marketing_posts")
    .select("*")
    .eq("calendar_id", calendarId)
    .eq("user_id", userId)
    .order("day_index", { ascending: true });

  const posts = (postRows ?? []).map((row) => mapPostRow(row as Record<string, unknown>));

  const { data: campaignRows } = await supabase
    .from("marketing_campaigns")
    .select("*")
    .eq("calendar_id", calendarId)
    .eq("user_id", userId)
    .order("created_at", { ascending: true });

  const campaigns = (campaignRows ?? []).map((row) =>
    mapCampaignRow(row as Record<string, unknown>, posts),
  );

  return {
    id: String(calendar.id),
    creationId: calendar.creation_id ? String(calendar.creation_id) : null,
    title: String(calendar.title),
    brief: {
      companyName: String(calendar.company_name ?? ""),
      sector: String(calendar.sector ?? ""),
      audience: String(calendar.audience ?? ""),
      networks: Array.isArray(calendar.networks)
        ? calendar.networks.map(String)
        : [],
      goals: String(calendar.goals ?? ""),
      frequency: String(calendar.frequency ?? ""),
      promotions: String(calendar.promotions ?? ""),
      events: String(calendar.events ?? ""),
      startDate: String(calendar.start_date),
    },
    posts,
    campaigns,
    demo: Boolean(calendar.demo),
    createdAt: String(calendar.created_at),
    updatedAt: String(calendar.updated_at),
  };
}

export async function listCalendarsFromTables(supabase: SupabaseClient, userId: string) {
  const { data, error } = await supabase
    .from("marketing_calendars")
    .select("id, title, start_date, sector, created_at, updated_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) return { error, rows: [] as Array<Record<string, unknown>> };
  return { error: null, rows: (data ?? []) as Array<Record<string, unknown>> };
}

export async function insertCalendarWithPosts(input: {
  supabase: SupabaseClient;
  userId: string;
  brief: CalendarBrief;
  posts: MarketingPost[];
  title: string;
  creationId: string | null;
  demo: boolean;
}): Promise<{ ok: true; calendar: MarketingCalendar } | { ok: false; missingTables: boolean; error: string }> {
  const calendarId = randomUUID();
  const now = new Date().toISOString();

  const { error: calendarError } = await input.supabase.from("marketing_calendars").insert({
    id: calendarId,
    user_id: input.userId,
    creation_id: input.creationId,
    title: input.title,
    company_name: input.brief.companyName,
    sector: input.brief.sector,
    audience: input.brief.audience,
    networks: input.brief.networks,
    goals: input.brief.goals,
    frequency: input.brief.frequency,
    promotions: input.brief.promotions,
    events: input.brief.events,
    start_date: input.brief.startDate,
    demo: input.demo,
  });

  if (calendarError) {
    return {
      ok: false,
      missingTables: isMissingRelationError(calendarError),
      error: calendarError.message,
    };
  }

  const postRows = input.posts.map((post) => ({
    id: post.id,
    calendar_id: calendarId,
    user_id: input.userId,
    campaign_id: null,
    day_index: post.dayIndex,
    post_date: post.date,
    objective: post.objective,
    content_type: post.contentType,
    network: post.network,
    subject: post.subject,
    hook: post.hook,
    body: post.body,
    hashtags: post.hashtags,
    suggested_time: post.suggestedTime,
    visual_idea: post.visualIdea,
    cta: post.cta,
    status: post.status,
  }));

  const { error: postsError } = await input.supabase.from("marketing_posts").insert(postRows);
  if (postsError) {
    await input.supabase.from("marketing_calendars").delete().eq("id", calendarId);
    return {
      ok: false,
      missingTables: isMissingRelationError(postsError),
      error: postsError.message,
    };
  }

  return {
    ok: true,
    calendar: {
      id: calendarId,
      creationId: input.creationId,
      title: input.title,
      brief: input.brief,
      posts: input.posts,
      campaigns: [],
      demo: input.demo,
      createdAt: now,
      updatedAt: now,
    },
  };
}

export async function updatePostInTables(
  supabase: SupabaseClient,
  userId: string,
  postId: string,
  patch: Partial<MarketingPost>,
  calendarId: string,
) {
  const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.date !== undefined) update.post_date = patch.date;
  if (patch.suggestedTime !== undefined) update.suggested_time = patch.suggestedTime;
  if (patch.network !== undefined) update.network = patch.network;
  if (patch.subject !== undefined) update.subject = patch.subject;
  if (patch.body !== undefined) update.body = patch.body;
  if (patch.hashtags !== undefined) update.hashtags = patch.hashtags;
  if (patch.objective !== undefined) update.objective = patch.objective;
  if (patch.hook !== undefined) update.hook = patch.hook;
  if (patch.cta !== undefined) update.cta = patch.cta;
  if (patch.visualIdea !== undefined) update.visual_idea = patch.visualIdea;
  if (patch.contentType !== undefined) update.content_type = patch.contentType;
  if (patch.status !== undefined) update.status = patch.status;
  if (patch.campaignId !== undefined) update.campaign_id = patch.campaignId;

  const { data, error } = await supabase
    .from("marketing_posts")
    .update(update)
    .eq("id", postId)
    .eq("user_id", userId)
    .eq("calendar_id", calendarId)
    .select("*")
    .maybeSingle();
  return { data, error };
}

export async function deletePostInTables(
  supabase: SupabaseClient,
  userId: string,
  postId: string,
  calendarId: string,
) {
  return supabase
    .from("marketing_posts")
    .delete()
    .eq("id", postId)
    .eq("user_id", userId)
    .eq("calendar_id", calendarId);
}

export async function insertCampaignInTables(input: {
  supabase: SupabaseClient;
  userId: string;
  calendarId: string;
  campaign: Omit<MarketingCampaign, "id" | "postIds"> & { id?: string };
}) {
  const id = input.campaign.id ?? randomUUID();
  const { data, error } = await input.supabase
    .from("marketing_campaigns")
    .insert({
      id,
      calendar_id: input.calendarId,
      user_id: input.userId,
      name: input.campaign.name,
      description: input.campaign.description,
      start_date: input.campaign.startDate || null,
      end_date: input.campaign.endDate || null,
      objective: input.campaign.objective,
      networks: input.campaign.networks,
      status: input.campaign.status,
    })
    .select("*")
    .maybeSingle();
  return { id, data, error };
}

export async function updateCreationJsonFallback(input: {
  supabase: SupabaseClient;
  userId: string;
  creationId: string;
  calendar: MarketingCalendar;
}) {
  const content = serializeCalendarCreation(calendarToCreationPayload(input.calendar));
  if (content.length > 19000) {
    return { error: "Calendrier trop volumineux pour le stockage creations." };
  }
  const { data: existing, error: readError } = await input.supabase
    .from("creations")
    .select("id, user_id")
    .eq("id", input.creationId)
    .eq("user_id", input.userId)
    .maybeSingle();
  if (readError || !existing) {
    return { error: "Création introuvable." };
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return { error: "Mise à jour indisponible (service role manquant)." };
  }
  const { error } = await admin
    .from("creations")
    .update({ content, title: input.calendar.title.slice(0, 400) })
    .eq("id", input.creationId)
    .eq("user_id", input.userId);
  return { error: error?.message ?? null };
}

export function calendarFromCreationRow(row: {
  id: string;
  title: string;
  content: string;
  demo: boolean;
  created_at: string;
}): MarketingCalendar | null {
  const parsed = parseCalendarCreation(row.content);
  if (!parsed || !parsed.posts.length) return null;
  return {
    id: parsed.calendarId || row.id,
    creationId: row.id,
    title: parsed.title || row.title,
    brief: parsed.brief,
    posts: parsed.posts,
    campaigns: parsed.campaigns ?? [],
    demo: row.demo,
    createdAt: row.created_at,
    updatedAt: row.created_at,
  };
}

export { serializeCalendarSummary, serializeCalendarCreation, calendarToCreationPayload };
