import type { PlvFields } from "./types.ts";
import { resolvePlvFormat } from "./formats.ts";

/**
 * Background-only prompt: atmosphere and product context, NEVER readable text,
 * prices, logos, or brand marks. Exact typography is composited later.
 */
export function buildPlvBackgroundPrompt(fields: PlvFields): string {
  const format = resolvePlvFormat(fields.format);
  const aspect = format
    ? `${format.exportWidth}x${format.exportHeight} (${format.label})`
    : fields.format;

  const product = fields.productName.trim() || "produit commercial";
  const sectorHints = [
    fields.support,
    fields.description.trim().slice(0, 180),
    fields.mood.trim().slice(0, 80),
    fields.style,
  ]
    .filter(Boolean)
    .join(" · ");

  return [
    "Create a high-end retail poster BACKGROUND only for a French local shop.",
    `Support type: ${fields.support}.`,
    `Visual style: ${fields.style}. Mood: ${fields.mood || "professional retail"}.`,
    `Product context (visual inspiration only, do not write words): ${product}.`,
    sectorHints ? `Commercial context: ${sectorHints}.` : "",
    `Color direction: primary ${fields.primaryColor}, secondary ${fields.secondaryColor}.`,
    `Aspect / framing for ${aspect}. Leave clean negative space in the center and lower third for later typography overlay.`,
    "Photoreal or refined graphic atmosphere suitable for print PLV.",
    "CRITICAL RULES:",
    "- Absolutely NO text, letters, numbers, prices, watermarks, captions, or typography of any kind.",
    "- Absolutely NO logos, brand marks, trademarks, or copyrighted characters.",
    "- No barcodes, QR codes, or fake packaging labels with readable writing.",
    "- Do not invent promotional stickers with words.",
    "Output a clean background scene or abstract commercial backdrop only.",
  ]
    .filter(Boolean)
    .join("\n");
}
