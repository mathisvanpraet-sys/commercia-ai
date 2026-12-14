import assert from "node:assert/strict";
import test from "node:test";
import { assertToolCallable, IMAGE_QUOTAS } from "../billing/plan-access.ts";
import { serializePlvContent, parsePlvContent } from "./content.ts";
import { resolvePlvFormat, formatsForSupport } from "./formats.ts";
import { buildDefaultPlvLayout } from "./layout.ts";
import { buildPrintPdf, readJpegSize } from "./pdf.ts";
import { buildPlvBackgroundPrompt } from "./prompt.ts";
import { PLV_TEMPLATES, templateToFields } from "./templates.ts";
import { decodePngOrJpegBase64, parsePlvFields, parsePlvLayoutPatch } from "./validate.ts";
import type { PlvFields } from "./types.ts";

const sampleFields: PlvFields = {
  support: "Affiche promotionnelle",
  format: "A3 portrait",
  productName: "Pain aux noix",
  description: "Farine locale",
  priceOriginal: "3,20 €",
  pricePromo: "2,80 €",
  discountPercent: "12",
  dateStart: "01/03",
  dateEnd: "15/03",
  storeName: "Maison Albane",
  adCopy: "Fait maison",
  companyName: "Maison Albane",
  primaryColor: "#0f172a",
  secondaryColor: "#38bdf8",
  style: "Moderne",
  mood: "Artisanal",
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

test("formats PLV résolus avec proportions et mapping OpenAI", () => {
  const a3 = resolvePlvFormat("A3 portrait");
  assert.ok(a3);
  assert.equal(a3!.openaiSize, "1024x1536");
  assert.ok(a3!.exportHeight > a3!.exportWidth);
  assert.ok(a3!.bleedMm >= 0);
  assert.ok(a3!.safeMm > 0);
  assert.ok(formatsForSupport("Étiquette de prix").includes("Format prix"));
});

test("validation champs — refuse couleurs invalides et produit vide", () => {
  assert.equal(parsePlvFields({ ...sampleFields, primaryColor: "red" }), null);
  assert.equal(parsePlvFields({ ...sampleFields, productName: "", adCopy: "" }), null);
  const ok = parsePlvFields(sampleFields);
  assert.ok(ok);
  assert.equal(ok!.productName, "Pain aux noix");
});

test("layout déterministe conserve les prix saisis", () => {
  const layout = buildDefaultPlvLayout(sampleFields);
  assert.equal(layout.priceOriginal, "3,20 €");
  assert.equal(layout.pricePromo, "2,80 €");
  assert.match(layout.badge, /12/);
  assert.equal(layout.storeName, "Maison Albane");
});

test("prompt fond IA interdit texte et logos", () => {
  const prompt = buildPlvBackgroundPrompt(sampleFields);
  assert.match(prompt, /NO text/i);
  assert.match(prompt, /NO logos/i);
  assert.doesNotMatch(prompt, /2,80 €/);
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
  assert.equal(parsed!.kind, "image");
  assert.equal(parsed!.plv?.fields?.pricePromo, "2,80 €");
});

test("modèles prêts à personnaliser", () => {
  assert.ok(PLV_TEMPLATES.length >= 8);
  const soldes = PLV_TEMPLATES.find((item) => item.id === "soldes");
  assert.ok(soldes);
  const fields = templateToFields(soldes!, "Boutique Test");
  assert.equal(fields.support, "Affiche vitrine");
  assert.equal(fields.storeName, "Boutique Test");
  assert.ok(resolvePlvFormat(fields.format));
});

test("decode image save — rejette payload trop petit", () => {
  assert.equal(decodePngOrJpegBase64("data:image/png;base64,YQ=="), null);
});

test("layout patch — bornes tailles", () => {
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
    panelOpacity: 1.5,
    contentAlign: "center",
  });
  assert.ok(patch);
  assert.equal(patch!.titleSize, 160);
  assert.equal(patch!.priceSize, 28);
  assert.equal(patch!.panelOpacity, 0.95);
});

/** Minimal valid JPEG (1x1) for PDF embedding tests. */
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

test("export PDF impression — blob PDF valide avec MediaBox", async () => {
  const jpeg = tinyJpeg();
  const size = readJpegSize(jpeg);
  assert.equal(size.width, 1);
  assert.equal(size.height, 1);
  const pdf = buildPrintPdf({
    jpegBytes: jpeg,
    widthMm: 210,
    heightMm: 297,
    pixelWidth: 1,
    pixelHeight: 1,
  });
  assert.equal(pdf.type, "application/pdf");
  const bytes = new Uint8Array(await pdf.arrayBuffer());
  const head = String.fromCharCode(...bytes.slice(0, 8));
  assert.equal(head.startsWith("%PDF"), true);
  const asText = Buffer.from(bytes).toString("latin1");
  assert.match(asText, /MediaBox/);
  assert.match(asText, /%%EOF/);
});
