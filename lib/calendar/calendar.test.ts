import assert from "node:assert/strict";
import test from "node:test";
import { assertToolCallable, TEXT_QUOTAS } from "../billing/plan-access.ts";
import { calendarToCsv, calendarToPrintableHtml } from "./export.ts";
import { toolLinkForPost } from "./links.ts";
import { buildFallbackCalendarPosts, parseCalendarAiResponse } from "./parse.ts";
import { parseCalendarCreation, serializeCalendarCreation } from "./content.ts";
import { parseCalendarBrief, parseCampaignInput, parsePostPatch } from "./validate.ts";
import type { CalendarBrief, MarketingCalendar } from "./types.ts";

const brief: CalendarBrief = {
  companyName: "Maison Albane",
  sector: "Boutique de vêtements",
  audience: "Femmes 25-45",
  networks: ["Instagram", "Facebook"],
  goals: "Trafic boutique",
  frequency: "5 posts / semaine",
  promotions: "Soldes jusqu'à -30 % sur une sélection",
  events: "",
  startDate: "2026-12-14",
};

test("accès Free et Premium refusés ; Pro et Business OK", () => {
  assert.equal(assertToolCallable("free", "calendrier").ok, false);
  assert.equal(assertToolCallable("premium", "calendrier").ok, false);
  assert.equal(assertToolCallable("pro", "calendrier").ok, true);
  assert.equal(assertToolCallable("business", "calendrier").ok, true);
  assert.equal(TEXT_QUOTAS.pro, 300);
});

test("génération fallback 30 jours consécutifs", () => {
  const posts = buildFallbackCalendarPosts(brief);
  assert.equal(posts.length, 30);
  assert.equal(posts[0]!.date, "2026-12-14");
  assert.equal(posts[1]!.date, "2026-12-15");
  assert.equal(posts[29]!.dayIndex, 30);
  const networks = new Set(posts.map((post) => post.network));
  assert.ok(networks.has("Instagram"));
  assert.doesNotMatch(posts.map((post) => post.body).join(" "), /-50 %/);
});

test("parse réponse IA calendrier", () => {
  const postsPayload = Array.from({ length: 30 }, (_, index) => ({
    dayIndex: index + 1,
    date: "2099-01-01",
    objective: "Visibilité",
    contentType: "Conseil",
    network: "Instagram",
    subject: `Sujet ${index + 1}`,
    hook: "Accroche",
    body: "Texte",
    hashtags: "#a #b",
    suggestedTime: "11:00",
    visualIdea: "Photo produit",
    cta: "Venez",
  }));
  const parsed = parseCalendarAiResponse(JSON.stringify({ posts: postsPayload }), brief);
  assert.ok(parsed);
  assert.equal(parsed![0]!.date, "2026-12-14");
  assert.equal(parsed!.length, 30);
});

test("validation brief et patch publication", () => {
  assert.ok(parseCalendarBrief(brief));
  assert.equal(parseCalendarBrief({ ...brief, networks: [] }), null);
  assert.equal(parseCalendarBrief({ ...brief, startDate: "14/12/2026" }), null);
  const patch = parsePostPatch({ status: "Pret", subject: "Nouveau titre" });
  assert.ok(patch);
  assert.equal(patch!.status, "Pret");
  assert.equal(parsePostPatch({ status: "Unknown" }), null);
  assert.equal(
    parseCampaignInput({ name: "Noël", startDate: "2026-12-20", endDate: "2026-12-10" }),
    null,
  );
  assert.ok(parseCampaignInput({ name: "Noël", startDate: "2026-12-01", endDate: "2026-12-24" }));
});

test("export CSV et HTML / liens outils", () => {
  const posts = buildFallbackCalendarPosts(brief);
  const calendar: MarketingCalendar = {
    id: "cal-1",
    creationId: "cre-1",
    title: "Calendrier test",
    brief,
    posts,
    campaigns: [],
    demo: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  const csv = calendarToCsv(calendar);
  assert.match(csv, /Date/);
  assert.match(csv, /2026-12-14/);
  const html = calendarToPrintableHtml(calendar);
  assert.match(html, /Calendrier test/);
  assert.match(html, /Programmé/);
  const links = toolLinkForPost(posts[0]!, brief.companyName);
  assert.ok(links.some((link) => link.href.includes("/outils/instagram")));
  assert.ok(links.some((link) => link.href.includes("/outils/visuels")));
  assert.ok(links.some((link) => link.href.includes("/outils/plv")));
  assert.ok(links.every((link) => link.href.includes("prefill=1")));
});

test("sérialisation creation calendrier", () => {
  const posts = buildFallbackCalendarPosts(brief).slice(0, 3);
  const payload = {
    kind: "marketing-calendar" as const,
    version: 1 as const,
    calendarId: "abc",
    title: "Test",
    brief,
    posts,
    campaigns: [],
  };
  const raw = serializeCalendarCreation(payload);
  const parsed = parseCalendarCreation(raw);
  assert.ok(parsed);
  assert.equal(parsed!.posts.length, 3);
});
