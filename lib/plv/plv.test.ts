import assert from "node:assert/strict";
import test from "node:test";
import { assertToolCallable, IMAGE_QUOTAS } from "../billing/plan-access.ts";
import {
  assertCommercialFactsPreserved,
  buildImprovePrompt,
  parseImproveResponse,
  parseProposeResponse,
} from "./assist.ts";
import { serializePlvContent, parsePlvContent } from "./content.ts";
import {
  buildOfferPhrase,
  formatFrenchDate,
  parseFrenchDate,
  validatePromotionDates,
} from "./dates.ts";
import { resolvePlvFormat, formatsForSupport } from "./formats.ts";
import { applyComposition, buildDefaultPlvLayout } from "./layout.ts";
import { buildPrintPdf, readJpegSize } from "./pdf.ts";
import {
  computeDiscount,
  formatDiscountLabel,
  parseEuroPrice,
  resolvePricePresentation,
  roundDiscountPercent,
} from "./pricing.ts";
import { buildPlvBackgroundPrompt } from "./prompt.ts";
import { PLV_TEMPLATES, templateToFields } from "./templates.ts";
import { decodePngOrJpegBase64, parsePlvFields, parsePlvLayoutPatch } from "./validate.ts";
import type { PlvFields } from "./types.ts";

const sampleFields: PlvFields = {
  support: "Affiche promotionnelle",
  format: "A3 portrait",
  productName: "Pain aux noix",
  description: "Farine locale",
  priceOriginal: "28 €",
  pricePromo: "22 €",
  discountPercent: "",
  dateStart: "20/12/2026",
  dateEnd: "30/12/2026",
  storeName: "Maison Albane",
  adCopy: "Fait maison",
  companyName: "Maison Albane",
  primaryColor: "#0f172a",
  secondaryColor: "#38bdf8",
  style: "Moderne",
  mood: "Artisanal",
  priceDisplayMode: "percent",
  discountRoundMode: "integer",
  customBadge: "",
  copyTone: "Commercial",
};

test("accès Free refusé pour plv", () => {
  const result = assertToolCallable("free", "plv");
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.reason, "plan");
  assert.equal(IMAGE_QUOTAS.free, 0);
});

test("accès Premium / Pro / Business autorisé pour plv", () => {
  assert.equal(assertToolCallable("premium", "plv").ok, true);
  assert.equal(assertToolCallable("pro", "plv").ok, true);
  assert.equal(assertToolCallable("business", "plv").ok, true);
});

test("calcul réduction 28→22 = 21,43 % arrondi intelligent", () => {
  const exact = computeDiscount({
    priceOriginal: "28 €",
    pricePromo: "22 €",
    roundMode: "one-decimal",
  });
  assert.equal(exact.ok, true);
  if (!exact.ok) return;
  assert.ok(Math.abs(exact.percent - ((28 - 22) / 28) * 100) < 0.0001);
  assert.equal(roundDiscountPercent(exact.percent, "integer"), 21);
  assert.equal(roundDiscountPercent(exact.percent, "one-decimal"), 21.4);
  assert.equal(formatDiscountLabel(exact.percent, "integer"), "-21 %");
  assert.equal(formatDiscountLabel(exact.percent, "one-decimal"), "-21,4 %");
});

test("prix invalides refusés", () => {
  assert.equal(parseEuroPrice("-5").ok, false);
  assert.equal(parseEuroPrice("abc").ok, false);
  assert.equal(parseEuroPrice("").ok, false);
  const higher = computeDiscount({ priceOriginal: "20 €", pricePromo: "25 €" });
  assert.equal(higher.ok, false);
  if (!higher.ok) assert.equal(higher.reason, "promo-higher");
});

test("modes d'affichage prix", () => {
  const percent = resolvePricePresentation({
    priceOriginal: "28 €",
    pricePromo: "22 €",
    displayMode: "percent",
    roundMode: "integer",
  });
  assert.equal(percent.showBadge, true);
  assert.equal(percent.badge, "-21 %");

  const promoOnly = resolvePricePresentation({
    priceOriginal: "28 €",
    pricePromo: "22 €",
    displayMode: "promo-only",
  });
  assert.equal(promoOnly.showBadge, false);
  assert.equal(promoOnly.showOriginal, false);

  const custom = resolvePricePresentation({
    priceOriginal: "28 €",
    pricePromo: "22 €",
    displayMode: "custom-badge",
    customBadge: "Prix choc",
  });
  assert.equal(custom.badge, "Prix choc");
});

test("dates françaises et refus dates inversées", () => {
  const start = parseFrenchDate("20/12/2026");
  const end = parseFrenchDate("30/12/2026");
  assert.ok(start && end);
  assert.equal(formatFrenchDate(start!), "20/12/2026");
  assert.match(buildOfferPhrase(start, end), /20 décembre 2026/);
  assert.match(buildOfferPhrase(start, end), /30 décembre 2026/);

  const invalid = validatePromotionDates({
    dateStart: "30/12/2026",
    dateEnd: "20/12/2026",
  });
  assert.equal(invalid.ok, false);
  assert.match(invalid.error ?? "", /antérieure/);

  const ended = validatePromotionDates({
    dateStart: "01/01/2020",
    dateEnd: "02/01/2020",
    now: new Date(2026, 11, 14),
  });
  assert.equal(ended.ok, true);
  assert.match(ended.warning ?? "", /terminée/);
});

test("layout conserve prix/dates exacts et badge auto", () => {
  const layout = buildDefaultPlvLayout(sampleFields);
  assert.equal(layout.priceOriginal, "28 €");
  assert.equal(layout.pricePromo, "22 €");
  assert.equal(layout.badge, "-21 %");
  assert.match(layout.footer, /Offre valable du 20 décembre 2026/);
});

test("changer de disposition conserve les infos", () => {
  const base = buildDefaultPlvLayout(sampleFields);
  const next = applyComposition(base, "bottom-price");
  assert.equal(next.pricePromo, "22 €");
  assert.equal(next.title, base.title);
  assert.equal(next.composition, "bottom-price");
});

test("prompt fond IA interdit texte et logos", () => {
  const prompt = buildPlvBackgroundPrompt(sampleFields);
  assert.match(prompt, /NO text/i);
  assert.match(prompt, /NO logos/i);
  assert.doesNotMatch(prompt, /22 €/);
});

test("assistance texte — parse + conservation des faits", () => {
  const prompt = buildImprovePrompt({
    text: "Profitez de notre pain a 22 € au lieu de 28 €",
    tone: "Commercial",
    fields: sampleFields,
  });
  assert.match(prompt, /INTERDIT/);
  assert.match(prompt, /22 €/);

  const parsed = parseImproveResponse(
    '{"improved":"Profitez de notre pain à 22 € au lieu de 28 €","slogans":["Goût maison"],"notes":"ok"}',
  );
  assert.ok(parsed);
  assert.equal(
    assertCommercialFactsPreserved({
      sourceText: "pain a 22 € au lieu de 28 €",
      improvedText: parsed!.improved,
      priceOriginal: "28 €",
      pricePromo: "22 €",
      dateStart: "",
      dateEnd: "",
    }),
    null,
  );

  const propose = parseProposeResponse(
    '{"title":"Chaussures","slogan":"Style assuré","hook":"Dès maintenant","adCopy":"Promo chaussures","description":"Confort","style":"Commercial","primaryColor":"#111111","secondaryColor":"#eeeeee","mood":"Mode","composition":"hero-center"}',
  );
  assert.ok(propose);
  assert.equal(propose!.title, "Chaussures");
});

test("sérialisation contenu création PLV compatible image", () => {
  const content = serializePlvContent({
    kind: "image",
    path: "user/demo.png",
    format: "A3 portrait",
    mime: "image/jpeg",
    width: 1754,
    height: 2480,
    style: "Moderne",
    plv: {
      support: sampleFields.support,
      style: sampleFields.style,
      layout: buildDefaultPlvLayout(sampleFields),
      fields: sampleFields,
    },
  });
  assert.ok(content.length < 19000);
  const parsed = parsePlvContent(content);
  assert.ok(parsed);
  assert.equal(parsed!.plv?.fields?.pricePromo, "22 €");
});

test("modèles enrichis réellement applicables", () => {
  assert.ok(PLV_TEMPLATES.length >= 20);
  for (const category of ["Promotions", "Alimentation", "Restauration", "Mode", "Événements"]) {
    assert.ok(PLV_TEMPLATES.some((item) => item.category === category));
  }
  const shoes = PLV_TEMPLATES.find((item) => item.id === "chaussures");
  assert.ok(shoes);
  const fields = templateToFields(shoes!, "Boutique Test");
  assert.equal(fields.priceOriginal, "99,90 €");
  assert.equal(fields.pricePromo, "79,90 €");
  assert.ok(resolvePlvFormat(fields.format));
});

test("validation champs refuse promo incohérente", () => {
  assert.equal(
    parsePlvFields({
      ...sampleFields,
      priceOriginal: "10 €",
      pricePromo: "20 €",
    }),
    null,
  );
  const ok = parsePlvFields(sampleFields);
  assert.ok(ok);
  assert.equal(ok!.discountPercent, "21.4");
});

test("layout patch — bornes tailles et composition", () => {
  const patch = parsePlvLayoutPatch({
    title: "Promo",
    subtitle: "",
    priceOriginal: "10 €",
    pricePromo: "8 €",
    badge: "-20 %",
    footer: "",
    storeName: "Shop",
    primaryColor: "#111111",
    secondaryColor: "#eeeeee",
    accentColor: "#ffffff",
    titleSize: 999,
    priceSize: 10,
    showPricePanel: true,
    showBadge: true,
    showOriginalPrice: true,
    panelOpacity: 1.5,
    contentAlign: "center",
    composition: "hero-center",
    fontId: "sora",
    titleOffsetY: 0,
    priceOffsetY: 0,
    badgeOffsetY: 0,
    contentGap: 1,
    showFrame: false,
    frameColor: "#eeeeee",
    showShapeAccent: false,
  });
  assert.ok(patch);
  assert.equal(patch!.titleSize, 160);
  assert.equal(patch!.priceSize, 28);
  assert.equal(patch!.panelOpacity, 0.95);
});

test("decode image save — rejette payload trop petit", () => {
  assert.equal(decodePngOrJpegBase64("data:image/png;base64,YQ=="), null);
});

test("formats PLV résolus", () => {
  const a3 = resolvePlvFormat("A3 portrait");
  assert.ok(a3);
  assert.equal(a3!.openaiSize, "1024x1536");
  assert.ok(formatsForSupport("Étiquette de prix").includes("Format prix"));
});

function tinyJpeg() {
  return Uint8Array.from([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01,
    0x00, 0x01, 0x00, 0x00, 0xff, 0xdb, 0x00, 0x43, 0x00, 0x08, 0x06, 0x06, 0x07, 0x06, 0x05, 0x08,
    0x07, 0x07, 0x07, 0x09, 0x09, 0x08, 0x0a, 0x0c, 0x14, 0x0d, 0x0c, 0x0b, 0x0b, 0x0c, 0x19, 0x12,
    0x13, 0x0f, 0x14, 0x1d, 0x1a, 0x1f, 0x1e, 0x1d, 0x1a, 0x1c, 0x1c, 0x20, 0x24, 0x2e, 0x27, 0x20,
    0x22, 0x2c, 0x23, 0x1c, 0x1c, 0x28, 0x37, 0x29, 0x2c, 0x30, 0x31, 0x34, 0x34, 0x34, 0x1f, 0x27,
    0x39, 0x3d, 0x38, 0x32, 0x3c, 0x2e, 0x33, 0x34, 0x32, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x01,
    0x00, 0x01, 0x01, 0x01, 0x11, 0x00, 0xff, 0xc4, 0x00, 0x14, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x03, 0xff, 0xc4, 0x00, 0x14,
    0x10, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x00, 0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0x7f, 0xff, 0xd9,
  ]);
}

test("export PDF impression — blob PDF valide", async () => {
  const jpeg = tinyJpeg();
  assert.equal(readJpegSize(jpeg).width, 1);
  const pdf = buildPrintPdf({
    jpegBytes: jpeg,
    widthMm: 210,
    heightMm: 297,
    pixelWidth: 1,
    pixelHeight: 1,
  });
  assert.equal(pdf.type, "application/pdf");
  const bytes = new Uint8Array(await pdf.arrayBuffer());
  assert.equal(String.fromCharCode(...bytes.slice(0, 4)), "%PDF");
});
