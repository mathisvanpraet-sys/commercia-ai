import {
  CALENDAR_FREQUENCIES,
  CALENDAR_NETWORKS,
  CALENDAR_SECTORS,
  CALENDAR_STATUSES,
  type CalendarBrief,
  type CalendarNetwork,
  type CalendarStatus,
  type MarketingCampaign,
  type MarketingPost,
} from "./types.ts";

function scrub(value: unknown, max: number) {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001F]/g, " ").trim().slice(0, max);
}

function isIsoDate(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export function parseCalendarBrief(input: unknown): CalendarBrief | null {
  if (!input || typeof input !== "object") return null;
  const source = input as Record<string, unknown>;
  const companyName = scrub(source.companyName, 200);
  const sector = scrub(source.sector, 120);
  if (!companyName || !sector) return null;
  if (
    !(CALENDAR_SECTORS as readonly string[]).includes(sector) &&
    sector !== "Autre activité"
  ) {
    // allow free text sector if non-empty already scrubbed
  }

  const startDate = scrub(source.startDate, 12);
  if (!isIsoDate(startDate)) return null;

  const networksRaw = Array.isArray(source.networks) ? source.networks : [];
  const networks = networksRaw
    .map((item) => scrub(item, 40))
    .filter((item): item is CalendarNetwork =>
      (CALENDAR_NETWORKS as readonly string[]).includes(item),
    );
  if (!networks.length) return null;

  const frequency = scrub(source.frequency, 80);
  if (frequency && !(CALENDAR_FREQUENCIES as readonly string[]).includes(frequency)) {
    // still accept custom short frequency
  }

  return {
    companyName,
    sector,
    audience: scrub(source.audience, 200),
    networks,
    goals: scrub(source.goals, 500),
    frequency: frequency || CALENDAR_FREQUENCIES[0],
    promotions: scrub(source.promotions, 500),
    events: scrub(source.events, 500),
    startDate,
  };
}

export function parsePostPatch(input: unknown): Partial<MarketingPost> | null {
  if (!input || typeof input !== "object") return null;
  const source = input as Record<string, unknown>;
  const patch: Partial<MarketingPost> = {};

  if ("date" in source) {
    const date = scrub(source.date, 12);
    if (!isIsoDate(date)) return null;
    patch.date = date;
  }
  if ("suggestedTime" in source) patch.suggestedTime = scrub(source.suggestedTime, 16);
  if ("network" in source) patch.network = scrub(source.network, 40);
  if ("subject" in source) patch.subject = scrub(source.subject, 200);
  if ("body" in source) patch.body = scrub(source.body, 4000);
  if ("hashtags" in source) patch.hashtags = scrub(source.hashtags, 500);
  if ("objective" in source) patch.objective = scrub(source.objective, 300);
  if ("hook" in source) patch.hook = scrub(source.hook, 300);
  if ("cta" in source) patch.cta = scrub(source.cta, 200);
  if ("visualIdea" in source) patch.visualIdea = scrub(source.visualIdea, 400);
  if ("contentType" in source) patch.contentType = scrub(source.contentType, 80);
  if ("status" in source) {
    const status = scrub(source.status, 24);
    if (!(CALENDAR_STATUSES as readonly string[]).includes(status)) return null;
    patch.status = status as CalendarStatus;
  }
  if ("campaignId" in source) {
    const value = source.campaignId;
    patch.campaignId = value === null ? null : scrub(value, 80) || null;
  }
  return patch;
}

export function parseCampaignInput(input: unknown): Omit<MarketingCampaign, "id" | "postIds"> | null {
  if (!input || typeof input !== "object") return null;
  const source = input as Record<string, unknown>;
  const name = scrub(source.name, 200);
  if (!name) return null;
  const startDate = scrub(source.startDate, 12);
  const endDate = scrub(source.endDate, 12);
  if (startDate && !isIsoDate(startDate)) return null;
  if (endDate && !isIsoDate(endDate)) return null;
  if (startDate && endDate && endDate < startDate) return null;
  const statusRaw = scrub(source.status, 24) || "Idee";
  if (!(CALENDAR_STATUSES as readonly string[]).includes(statusRaw)) return null;
  const networks = Array.isArray(source.networks)
    ? source.networks.map((item) => scrub(item, 40)).filter(Boolean)
    : [];
  return {
    name,
    description: scrub(source.description, 1000),
    startDate,
    endDate,
    objective: scrub(source.objective, 300),
    networks,
    status: statusRaw as CalendarStatus,
  };
}

export function tablesMissingError(message: string) {
  return {
    error: `${message} Appliquez supabase/add-marketing-calendar.sql sur Preview (SQL Editor), puis réessayez.`,
    code: "calendar_tables_missing" as const,
  };
}
