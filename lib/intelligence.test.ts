import assert from "node:assert/strict";
import test from "node:test";
import { buildIntelligenceSnapshot, intelligenceRecommendations } from "./intelligence.ts";

test("intelligence never invents sales performance", () => {
  const snapshot = buildIntelligenceSnapshot({
    creations: [
      {
        id: "1",
        tool: "visuels",
        title: "Visuel",
        content: "",
        demo: true,
        createdAt: "2026-12-18",
        imageUrl: "https://example.test/a.png",
        kind: "image",
      },
    ],
    calendars: [{ id: "cal-1" }],
    campaigns: null,
  });
  assert.equal(snapshot.imageCreations, 1);
  assert.equal(snapshot.campaignsAvailable, false);
  assert.equal(snapshot.salesPerformance, null);
  assert.match(snapshot.salesNote, /non disponibles/);
  const tips = intelligenceRecommendations(snapshot);
  assert.ok(tips.some((tip) => /non disponibles/.test(tip.text)));
});
