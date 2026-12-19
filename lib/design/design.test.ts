import assert from "node:assert/strict";
import test from "node:test";
import { DESIGN_FORMATS, designFormatFromQuery, getDesignFormat } from "./formats.ts";
import {
  applyDesignTemplate,
  designDraftReady,
  designFilename,
  emptyDesignDraft,
  normalizeDesignDraft,
} from "./spec.ts";
import { DESIGN_TEMPLATES } from "./templates.ts";

test("design formats cover Instagram, Facebook and posters", () => {
  const labels = DESIGN_FORMATS.map((format) => format.label);
  assert.ok(labels.includes("Instagram carré"));
  assert.ok(labels.includes("Facebook"));
  assert.ok(labels.includes("Affiche A3"));
  assert.equal(getDesignFormat("facebook").width, 1200);
  assert.equal(designFormatFromQuery("Story"), "story");
  assert.equal(designFormatFromQuery("Affiche A4"), "poster-a4");
});

test("templates keep professional defaults and color overrides", () => {
  assert.ok(DESIGN_TEMPLATES.length >= 5);
  const draft = applyDesignTemplate(emptyDesignDraft("Maison Albane"), "prix-fort");
  assert.equal(draft.layout, "price-focus");
  assert.equal(draft.shopName, "Maison Albane");
  const custom = normalizeDesignDraft({ ...draft, primaryColor: "#112233", productName: "Sac cabas", price: "89 €" });
  assert.equal(custom.primaryColor, "#112233");
  assert.equal(designDraftReady(custom), true);
  assert.match(designFilename(custom), /Maison_Albane/);
});

test("invalid colors fall back to the template", () => {
  const draft = normalizeDesignDraft({ primaryColor: "blue", productName: "Pain" });
  assert.equal(draft.primaryColor, "#0f172a");
  assert.equal(designDraftReady(draft), false);
});
