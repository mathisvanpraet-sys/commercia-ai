import assert from "node:assert/strict";
import test from "node:test";
import {
  buildOverlayFromFields,
  overlayHasContent,
  OVERLAY_LAYOUT_OPTIONS,
} from "./image-overlay.ts";
import { buildImageAdPrompt } from "./image-prompt.ts";

test("overlay fields are trimmed and capped", () => {
  const overlay = buildOverlayFromFields(
    {
      commerce: "  Maison Albane  ",
      produit: "Sac cabas",
      texte: "Offre de saison",
      prix: "89 €",
      promo: "-20 %",
      date: "Jusqu'au 30 juin",
    },
    "price-corner",
  );
  assert.equal(overlay.shopName, "Maison Albane");
  assert.equal(overlay.price, "89 €");
  assert.equal(overlay.layout, "price-corner");
  assert.equal(overlayHasContent(overlay), true);
  assert.ok(OVERLAY_LAYOUT_OPTIONS.some((item) => item.id === "bottom-bar"));
});

test("empty overlay has no content", () => {
  assert.equal(overlayHasContent(buildOverlayFromFields({})), false);
});

test("hybrid image prompt forbids invented prices and favors photo realism", () => {
  const prompt = buildImageAdPrompt({
    commerce: "Boulangerie du Parc",
    produit: "Pain aux noix",
    description: "Boulangerie artisanale de quartier",
    prix: "3,20 €",
    texte: "Frais du jour",
    format: "Instagram carré",
    style: "Gastronomie",
  });
  assert.match(prompt, /Boulangerie|bakery|artisan/i);
  assert.match(prompt, /photorealistic|commercial advertising/i);
  assert.match(prompt, /HYBRID TEXT PIPELINE|Do NOT render prices/i);
  assert.match(prompt, /3,20|Reference price/i);
  assert.match(prompt, /No misshapen|negative space|lower third/i);
});

test("sector cues cover clothing and beauty", () => {
  const fashion = buildImageAdPrompt({
    produit: "Manteau laine",
    description: "Boutique de vêtements prêt-à-porter",
    format: "Instagram portrait",
    style: "Lifestyle commercial",
  });
  assert.match(fashion, /apparel|fabric|boutique/i);

  const beauty = buildImageAdPrompt({
    produit: "Sérum visage",
    description: "Institut de beauté",
    format: "Story",
    style: "Minimaliste haut de gamme",
  });
  assert.match(beauty, /beauty|spa|clean/i);
});
