import assert from "node:assert/strict";
import test from "node:test";
import { buildImageAdPrompt } from "./image-prompt.ts";

/** Controlled prompt fixtures — no OpenAI calls (cost-safe). */
const sectors = [
  {
    name: "boulangerie",
    fields: {
      commerce: "Boulangerie du Parc",
      produit: "Pain aux noix",
      description: "Boulangerie artisanale de quartier",
      format: "Instagram carré",
      style: "Gastronomie",
      prix: "3,20 €",
    },
    expect: /bakery|artisan|flour|crust/i,
  },
  {
    name: "restaurant",
    fields: {
      commerce: "Bistrot Clarisse",
      produit: "Plat du jour",
      description: "Restaurant de quartier",
      format: "Facebook",
      style: "Photographie publicitaire premium",
    },
    expect: /hospitality|food|plating|tabletop/i,
  },
  {
    name: "vetements",
    fields: {
      commerce: "Atelier Mode",
      produit: "Manteau laine",
      description: "Boutique de vêtements",
      format: "Instagram portrait",
      style: "Lifestyle commercial",
    },
    expect: /apparel|fabric|boutique/i,
  },
  {
    name: "epicerie",
    fields: {
      commerce: "Épicerie du Marché",
      produit: "Panier de saison",
      description: "Épicerie fine alimentaire",
      format: "Carré",
      style: "Ambiance boutique",
    },
    expect: /produce|market|food|épicerie|alimentaire/i,
  },
  {
    name: "beaute",
    fields: {
      commerce: "Institut Lumière",
      produit: "Soin visage",
      description: "Institut de beauté",
      format: "Story",
      style: "Minimaliste haut de gamme",
    },
    expect: /beauty|spa|clean/i,
  },
] as const;

for (const sector of sectors) {
  test(`sector prompt fixture — ${sector.name}`, () => {
    const prompt = buildImageAdPrompt({ ...sector.fields });
    assert.match(prompt, /HYBRID TEXT PIPELINE|Do NOT render prices/i);
    assert.match(prompt, /photorealistic/i);
    assert.match(prompt, sector.expect);
    assert.match(prompt, /negative space|lower third/i);
  });
}
