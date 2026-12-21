import assert from "node:assert/strict";
import test from "node:test";
import { buildPrompt, merchantSectorGuide } from "./prompts.ts";

const sectors = [
  {
    name: "boulangerie",
    fields: { commerce: "Boulangerie du Parc", sujet: "Fournée du matin", style: "Chaleureux" },
    expect: /boulangerie/i,
  },
  {
    name: "restaurant",
    fields: { commerce: "Bistrot Clarisse", sujet: "Plat du jour", style: "Direct" },
    expect: /restauration/i,
  },
  {
    name: "coiffure",
    fields: { commerce: "Salon Camille", sujet: "Coupe courte", style: "Élégant" },
    expect: /coiffure/i,
  },
  {
    name: "magasin",
    fields: { commerce: "Boutique du Quai", sujet: "Nouvelle vitrine", style: "Élégant" },
    expect: /magasin indépendant/i,
  },
  {
    name: "alimentaire",
    fields: { commerce: "Épicerie du Marché", sujet: "Panier de saison", style: "Chaleureux" },
    expect: /alimentaire/i,
  },
] as const;

for (const sector of sectors) {
  test(`merchant prompt stays sector-aware — ${sector.name}`, () => {
    const guide = merchantSectorGuide({ ...sector.fields });
    assert.match(guide, sector.expect);
    assert.match(guide, /N'invente/i);
    const prompt = buildPrompt("instagram", { ...sector.fields });
    assert.ok(prompt);
    assert.match(prompt!, sector.expect);
    assert.match(prompt!, /N'invente aucun prix/i);
    assert.match(prompt!, /Langage simple/i);
  });
}

test("unknown commerce still forbids invented facts", () => {
  const prompt = buildPrompt("facebook", {
    commerce: "Atelier Novae",
    sujet: "Portes ouvertes",
    style: "Direct",
  });
  assert.ok(prompt);
  assert.match(prompt!, /N'invente/i);
});
