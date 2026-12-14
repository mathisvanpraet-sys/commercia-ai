import { validatePromotionDates } from "./dates.ts";
import { resolvePricePresentation } from "./pricing.ts";
import { PLV_COLOR_PRESETS } from "./suggestions.ts";
import type { PlvFields, PlvLayout, PlvStyle } from "./types.ts";

function clean(value: string | undefined) {
  return (value ?? "").replace(/[\u0000-\u001F]/g, " ").trim();
}

export function buildDefaultPlvLayout(fields: PlvFields): PlvLayout {
  const style = fields.style as PlvStyle;
  const preset = PLV_COLOR_PRESETS[style] ?? PLV_COLOR_PRESETS.Moderne;
  const primary = clean(fields.primaryColor) || preset.primary;
  const secondary = clean(fields.secondaryColor) || preset.secondary;
  const isLabel =
    fields.support === "Étiquette de prix" || fields.support === "Stop-rayon";

  const presentation = resolvePricePresentation({
    priceOriginal: fields.priceOriginal,
    pricePromo: fields.pricePromo,
    displayMode: fields.priceDisplayMode ?? "percent",
    customBadge: fields.customBadge,
    roundMode: fields.discountRoundMode ?? "integer",
  });

  const dates = validatePromotionDates({
    dateStart: fields.dateStart,
    dateEnd: fields.dateEnd,
  });

  const footerParts = [dates.phrase, clean(fields.adCopy)].filter(Boolean);

  let badge = presentation.badge;
  if (!badge) {
    if (fields.support === "Affiche événementielle") badge = "ÉVÉNEMENT";
    else if (fields.support === "Menu") badge = "MENU";
    else if (clean(fields.customBadge)) badge = clean(fields.customBadge);
    else badge = clean(fields.adCopy).slice(0, 24) || "NOUVEAUTÉ";
  }

  return {
    title: clean(fields.productName) || clean(fields.adCopy) || "Votre offre",
    subtitle: clean(fields.description) || clean(fields.adCopy),
    priceOriginal: clean(fields.priceOriginal),
    pricePromo: clean(fields.pricePromo),
    badge,
    footer: footerParts.join(" · ").slice(0, 180),
    storeName: clean(fields.storeName) || clean(fields.companyName),
    primaryColor: primary,
    secondaryColor: secondary,
    accentColor: preset.accent,
    titleSize: isLabel ? 64 : 86,
    priceSize: isLabel ? 72 : 96,
    showPricePanel: presentation.showPricePanel,
    showBadge: presentation.showBadge || Boolean(badge && fields.priceDisplayMode === "custom-badge"),
    showOriginalPrice: presentation.showOriginal,
    panelOpacity: 0.84,
    contentAlign: "center",
    composition: isLabel ? "label-compact" : "hero-center",
    fontId: "sora",
    titleOffsetY: 0,
    priceOffsetY: 0,
    badgeOffsetY: 0,
    contentGap: 1,
    showFrame: false,
    frameColor: secondary,
    showShapeAccent: style === "Festif" || style === "Commercial",
  };
}

export function layoutWithoutLogo(layout: PlvLayout): Omit<PlvLayout, "logoDataUrl"> {
  const { logoDataUrl: _logo, ...rest } = layout;
  return rest;
}

/** Apply a composition preset without losing copy/prices/colors. */
export function applyComposition(layout: PlvLayout, composition: PlvLayout["composition"]): PlvLayout {
  const base = { ...layout, composition };
  switch (composition) {
    case "top-banner":
      return {
        ...base,
        contentAlign: "center",
        titleOffsetY: -8,
        priceOffsetY: 18,
        badgeOffsetY: -4,
        contentGap: 1.05,
      };
    case "bottom-price":
      return {
        ...base,
        contentAlign: "center",
        titleOffsetY: -12,
        priceOffsetY: 28,
        badgeOffsetY: -6,
        contentGap: 1.1,
      };
    case "label-compact":
      return {
        ...base,
        contentAlign: "center",
        titleSize: Math.min(layout.titleSize, 70),
        priceSize: Math.min(layout.priceSize, 78),
        titleOffsetY: 0,
        priceOffsetY: 4,
        badgeOffsetY: 0,
        contentGap: 0.85,
        showFrame: true,
      };
    case "split-promo":
      return {
        ...base,
        contentAlign: "left",
        titleOffsetY: 0,
        priceOffsetY: 8,
        badgeOffsetY: 0,
        contentGap: 1,
      };
    case "hero-center":
    default:
      return {
        ...base,
        contentAlign: "center",
        titleOffsetY: 0,
        priceOffsetY: 0,
        badgeOffsetY: 0,
        contentGap: 1,
      };
  }
}
