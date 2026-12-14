import { randomUUID } from "crypto";
import {
  CALENDAR_CONTENT_TYPES,
  CALENDAR_NETWORKS,
  type CalendarBrief,
  type MarketingPost,
} from "./types.ts";

function scrub(value: unknown, max: number) {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001F]/g, " ").trim().slice(0, max);
}

function addDays(isoDate: string, days: number) {
  const [y, m, d] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(y!, m! - 1, d!));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function normalizeNetwork(raw: string, allowed: string[]) {
  const value = scrub(raw, 40);
  if (allowed.includes(value)) return value;
  if (CALENDAR_NETWORKS.includes(value as (typeof CALENDAR_NETWORKS)[number])) return value;
  return allowed[0] ?? "Instagram";
}

function normalizeType(raw: string) {
  const value = scrub(raw, 80);
  if ((CALENDAR_CONTENT_TYPES as readonly string[]).includes(value)) return value;
  return "Conseil";
}

export function parseCalendarAiResponse(
  raw: string,
  brief: CalendarBrief,
): MarketingPost[] | null {
  try {
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) return null;
    const parsed = JSON.parse(match[0]) as { posts?: unknown };
    if (!Array.isArray(parsed.posts) || parsed.posts.length < 28) return null;

    const allowedNetworks =
      brief.networks.length > 0 ? brief.networks.map(String) : [...CALENDAR_NETWORKS];

    const posts: MarketingPost[] = [];
    for (let i = 0; i < 30; i += 1) {
      const source = (parsed.posts[i] ?? {}) as Record<string, unknown>;
      const expectedDate = addDays(brief.startDate, i);
      posts.push({
        id: randomUUID(),
        dayIndex: i + 1,
        date: expectedDate,
        objective: scrub(source.objective, 300) || scrub(brief.goals, 300) || "Visibilité",
        contentType: normalizeType(String(source.contentType ?? "Conseil")),
        network: normalizeNetwork(String(source.network ?? ""), allowedNetworks),
        subject: scrub(source.subject, 200) || `Publication jour ${i + 1}`,
        hook: scrub(source.hook, 300),
        body: scrub(source.body, 2000),
        hashtags: scrub(source.hashtags, 500),
        suggestedTime: scrub(source.suggestedTime, 16) || "10:00",
        visualIdea: scrub(source.visualIdea, 400),
        cta: scrub(source.cta, 200),
        status: "Idee",
        campaignId: null,
      });
    }
    return posts;
  } catch {
    return null;
  }
}

/** Deterministic fallback when AI JSON fails or demo mode — never invents fake discounts. */
export function buildFallbackCalendarPosts(brief: CalendarBrief): MarketingPost[] {
  const networks =
    brief.networks.length > 0 ? brief.networks.map(String) : ["Instagram", "Facebook"];
  const types = [...CALENDAR_CONTENT_TYPES];
  const posts: MarketingPost[] = [];
  for (let i = 0; i < 30; i += 1) {
    const network = networks[i % networks.length]!;
    const contentType = types[i % types.length]!;
    const date = addDays(brief.startDate, i);
    posts.push({
      id: randomUUID(),
      dayIndex: i + 1,
      date,
      objective: brief.goals || "Faire connaître le commerce",
      contentType,
      network,
      subject: `${contentType} — ${brief.sector}`,
      hook: `Une idée pour ${brief.companyName || "votre commerce"}`,
      body: [
        `Jour ${i + 1} : mise en avant ${contentType.toLowerCase()} pour ${brief.sector}.`,
        brief.promotions
          ? `S'appuyer uniquement sur les promotions indiquées : ${brief.promotions}.`
          : "Pas de promotion chiffrée inventée.",
        brief.audience ? `Adapter le ton à : ${brief.audience}.` : "",
      ]
        .filter(Boolean)
        .join(" "),
      hashtags: `#${String(brief.sector).replace(/\s+/g, "")} #commerce #local`,
      suggestedTime: i % 2 === 0 ? "10:00" : "18:00",
      visualIdea: `Visuel simple illustrant : ${contentType.toLowerCase()}`,
      cta: "Passez nous voir en magasin",
      status: "Idee",
      campaignId: null,
    });
  }
  return posts;
}
