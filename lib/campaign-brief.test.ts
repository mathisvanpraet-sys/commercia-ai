import assert from "node:assert/strict";
import test from "node:test";
import {
  buildStoryboard,
  campaignBriefReady,
  campaignToolLinks,
  normalizeCampaignBrief,
} from "./campaign-brief.ts";

const brief = normalizeCampaignBrief({
  commerce: "Boulangerie du Parc",
  produit: "Tarte citron",
  objectif: "Faire venir ce week-end",
  budget: "80 €",
  periode: "Samedi et dimanche",
  publicCible: "Clientèle du quartier",
});

test("campaign brief requires commerce, product and objective", () => {
  assert.equal(campaignBriefReady(brief), true);
  assert.equal(campaignBriefReady(normalizeCampaignBrief({ commerce: "A" })), false);
});

test("campaign links prefill existing tools and stay honest", () => {
  const links = campaignToolLinks(brief);
  assert.ok(links.some((link) => link.href.startsWith("/studio/design?") && link.href.includes("prefill=1")));
  assert.ok(links.some((link) => link.href.startsWith("/studio/plv?")));
  assert.ok(links.some((link) => link.href.startsWith("/outils/calendrier?")));
  assert.ok(links.every((link) => !/vidéo générée|performance/i.test(link.detail)));
});

test("storyboard is a scene list, not a generated video", () => {
  const scenes = buildStoryboard(brief);
  assert.equal(scenes.length, 4);
  assert.match(scenes[0]?.visual ?? "", /Boulangerie du Parc/);
  assert.doesNotMatch(JSON.stringify(scenes), /vidéo générée/i);
});
