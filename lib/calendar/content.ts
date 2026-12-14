import type { CalendarCreationPayload, MarketingCalendar } from "./types.ts";

export function serializeCalendarCreation(payload: CalendarCreationPayload): string {
  return JSON.stringify(payload);
}

export function parseCalendarCreation(content: string): CalendarCreationPayload | null {
  const trimmed = content.trim();
  if (!trimmed.startsWith("{")) return null;
  try {
    const parsed = JSON.parse(trimmed) as Partial<CalendarCreationPayload>;
    if (parsed.kind !== "marketing-calendar") return null;
    if (!parsed.brief || !Array.isArray(parsed.posts)) return null;
    return {
      kind: "marketing-calendar",
      version: 1,
      calendarId: typeof parsed.calendarId === "string" ? parsed.calendarId : "",
      title: typeof parsed.title === "string" ? parsed.title : "Calendrier marketing",
      brief: parsed.brief,
      posts: parsed.posts,
      campaigns: Array.isArray(parsed.campaigns) ? parsed.campaigns : [],
    };
  } catch {
    return null;
  }
}

export function calendarToCreationPayload(calendar: MarketingCalendar): CalendarCreationPayload {
  return {
    kind: "marketing-calendar",
    version: 1,
    calendarId: calendar.id,
    title: calendar.title,
    brief: calendar.brief,
    posts: calendar.posts,
    campaigns: calendar.campaigns,
  };
}

/** Compact summary for creations.content when posts live in dedicated tables (< 20k). */
export function serializeCalendarSummary(calendar: MarketingCalendar): string {
  const payload = {
    kind: "marketing-calendar",
    version: 1,
    calendarId: calendar.id,
    title: calendar.title,
    brief: calendar.brief,
    postCount: calendar.posts.length,
    campaignCount: calendar.campaigns.length,
    startDate: calendar.brief.startDate,
    networks: calendar.brief.networks,
  };
  return JSON.stringify(payload);
}
