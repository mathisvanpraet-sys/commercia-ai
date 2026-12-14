import { PLV_COLOR_PRESETS } from "./suggestions.ts";
import type { PlvFields, PlvLayout, PlvStyle } from "./types.ts";

function clean(value: string | undefined) {
  return (value ?? "").replace(/[\u0000-\u001F]/g, " ").trim();
}

function badgeFromFields(fields: PlvFields) {
  const pct = clean(fields.discountPercent).replace(/%/g, "");
  if (pct) return `-${pct} %`;
  if (clean(fields.pricePromo) && clean(fields.priceOriginal)) return "PROMO";
  if (fields.support === "Affiche événementielle") return "ÉVÉNEMENT";
  if (fields.support === "Menu") return "MENU";
  return clean(fields.adCopy).slice(0, 24) || "NOUVEAUTÉ";
}

function dateLine(fields: PlvFields) {
  const start = clean(fields.dateStart);
  const end = clean(fields.dateEnd);
  if (start && end) return `Du ${start} au ${end}`;
  if (start) return `À partir du ${start}`;
  if (end) return `Jusqu'au ${end}`;
  return "";
}

export function buildDefaultPlvLayout(fields: PlvFields): PlvLayout {
  const style = fields.style as PlvStyle;
  const preset = PLV_COLOR_PRESETS[style] ?? PLV_COLOR_PRESETS.Moderne;
  const primary = clean(fields.primaryColor) || preset.primary;
  const secondary = clean(fields.secondaryColor) || preset.secondary;
  const isLabel =
    fields.support === "Étiquette de prix" || fields.support === "Stop-rayon";

  return {
    title: clean(fields.productName) || clean(fields.adCopy) || "Votre offre",
    subtitle: clean(fields.description) || clean(fields.adCopy),
    priceOriginal: clean(fields.priceOriginal),
    pricePromo: clean(fields.pricePromo),
    badge: badgeFromFields(fields),
    footer: [dateLine(fields), clean(fields.adCopy)].filter(Boolean).join(" · ").slice(0, 160),
    storeName: clean(fields.storeName) || clean(fields.companyName),
    primaryColor: primary,
    secondaryColor: secondary,
    accentColor: preset.accent,
    titleSize: isLabel ? 64 : 86,
    priceSize: isLabel ? 72 : 96,
    showPricePanel: Boolean(clean(fields.pricePromo) || clean(fields.priceOriginal)),
    showBadge: true,
    panelOpacity: 0.82,
    contentAlign: "center",
  };
}

export function layoutWithoutLogo(layout: PlvLayout): Omit<PlvLayout, "logoDataUrl"> {
  const { logoDataUrl: _logo, ...rest } = layout;
  return rest;
}
