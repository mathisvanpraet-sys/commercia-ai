import { isPlvCompositionId } from "./compositions.ts";
import { resolvePlvFormat } from "./formats.ts";
import { validatePromotionDates } from "./dates.ts";
import { computeDiscount } from "./pricing.ts";
import {
  PLV_COPY_TONES,
  PLV_STYLES,
  PLV_SUPPORTS,
  type PlvCopyTone,
  type PlvFields,
  type PlvLayout,
  type PlvStyle,
  type PlvSupport,
} from "./types.ts";

function scrub(value: unknown, max: number) {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001F]/g, " ").trim().slice(0, max);
}

function isHexColor(value: string) {
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(value);
}

export function parsePlvFields(input: unknown): PlvFields | null {
  if (!input || typeof input !== "object") return null;
  const source = input as Record<string, unknown>;

  const support = scrub(source.support, 80) as PlvSupport;
  if (!(PLV_SUPPORTS as readonly string[]).includes(support)) return null;

  const format = scrub(source.format, 80);
  if (!format || !resolvePlvFormat(format)) return null;

  const style = scrub(source.style, 40) as PlvStyle;
  if (!(PLV_STYLES as readonly string[]).includes(style)) return null;

  const primaryColor = scrub(source.primaryColor, 20) || "#0f172a";
  const secondaryColor = scrub(source.secondaryColor, 20) || "#38bdf8";
  if (!isHexColor(primaryColor) || !isHexColor(secondaryColor)) return null;

  const productName = scrub(source.productName, 120);
  const adCopy = scrub(source.adCopy, 400);
  if (!productName && !adCopy) return null;

  const priceDisplayModeRaw = scrub(source.priceDisplayMode, 24) || "percent";
  const priceDisplayMode =
    priceDisplayModeRaw === "strikethrough" ||
    priceDisplayModeRaw === "promo-only" ||
    priceDisplayModeRaw === "custom-badge" ||
    priceDisplayModeRaw === "percent"
      ? priceDisplayModeRaw
      : "percent";

  const discountRoundModeRaw = scrub(source.discountRoundMode, 16) || "integer";
  const discountRoundMode = discountRoundModeRaw === "one-decimal" ? "one-decimal" : "integer";

  const copyToneRaw = scrub(source.copyTone, 40) as PlvCopyTone;
  const copyTone = (PLV_COPY_TONES as readonly string[]).includes(copyToneRaw)
    ? copyToneRaw
    : "Commercial";

  const dateStart = scrub(source.dateStart, 40);
  const dateEnd = scrub(source.dateEnd, 40);
  const dates = validatePromotionDates({ dateStart, dateEnd });
  if (!dates.ok) return null;

  const priceOriginal = scrub(source.priceOriginal, 40);
  const pricePromo = scrub(source.pricePromo, 40);
  if (priceOriginal || pricePromo) {
    const discount = computeDiscount({ priceOriginal, pricePromo, roundMode: discountRoundMode });
    if (!discount.ok && discount.reason === "promo-higher") return null;
    if (!discount.ok && discount.reason === "invalid") return null;
  }

  const autoDiscount = computeDiscount({ priceOriginal, pricePromo, roundMode: discountRoundMode });

  return {
    support,
    format,
    productName,
    description: scrub(source.description, 500),
    priceOriginal,
    pricePromo,
    discountPercent: autoDiscount.ok
      ? String(Math.round(autoDiscount.percent * 10) / 10)
      : scrub(source.discountPercent, 12),
    dateStart: dates.startDisplay || dateStart,
    dateEnd: dates.endDisplay || dateEnd,
    storeName: scrub(source.storeName, 120),
    adCopy,
    companyName: scrub(source.companyName, 120),
    primaryColor,
    secondaryColor,
    style,
    mood: scrub(source.mood, 120),
    priceDisplayMode,
    discountRoundMode,
    customBadge: scrub(source.customBadge, 40),
    copyTone,
  };
}

export function parsePlvLayoutPatch(input: unknown): PlvLayout | null {
  if (!input || typeof input !== "object") return null;
  const source = input as Record<string, unknown>;
  const str = (key: string, max: number) => scrub(source[key], max);
  const num = (key: string, fallback: number) => {
    const value = source[key];
    return typeof value === "number" && Number.isFinite(value) ? value : fallback;
  };
  const bool = (key: string, fallback: boolean) =>
    typeof source[key] === "boolean" ? (source[key] as boolean) : fallback;

  const primaryColor = str("primaryColor", 20) || "#0f172a";
  const secondaryColor = str("secondaryColor", 20) || "#38bdf8";
  const accentColor = str("accentColor", 20) || "#ffffff";
  const frameColor = str("frameColor", 20) || secondaryColor;
  if (![primaryColor, secondaryColor, accentColor, frameColor].every(isHexColor)) return null;

  const align = str("contentAlign", 12);
  if (align !== "left" && align !== "center" && align !== "right") return null;

  const compositionRaw = str("composition", 32) || "hero-center";
  if (!isPlvCompositionId(compositionRaw)) return null;

  const fontIdRaw = str("fontId", 24) || "sora";
  const fontId =
    fontIdRaw === "manrope" ||
    fontIdRaw === "georgia" ||
    fontIdRaw === "impact" ||
    fontIdRaw === "verdana" ||
    fontIdRaw === "sora"
      ? fontIdRaw
      : "sora";

  return {
    title: str("title", 120),
    subtitle: str("subtitle", 400),
    priceOriginal: str("priceOriginal", 40),
    pricePromo: str("pricePromo", 40),
    badge: str("badge", 40),
    footer: str("footer", 200),
    storeName: str("storeName", 120),
    primaryColor,
    secondaryColor,
    accentColor,
    titleSize: Math.min(160, Math.max(28, num("titleSize", 86))),
    priceSize: Math.min(180, Math.max(28, num("priceSize", 96))),
    showPricePanel: bool("showPricePanel", true),
    showBadge: bool("showBadge", true),
    showOriginalPrice: bool("showOriginalPrice", true),
    panelOpacity: Math.min(0.95, Math.max(0.35, num("panelOpacity", 0.82))),
    contentAlign: align as "left" | "center" | "right",
    composition: compositionRaw,
    fontId,
    titleOffsetY: Math.min(40, Math.max(-40, num("titleOffsetY", 0))),
    priceOffsetY: Math.min(40, Math.max(-40, num("priceOffsetY", 0))),
    badgeOffsetY: Math.min(40, Math.max(-40, num("badgeOffsetY", 0))),
    contentGap: Math.min(1.4, Math.max(0.7, num("contentGap", 1))),
    showFrame: bool("showFrame", false),
    frameColor,
    showShapeAccent: bool("showShapeAccent", false),
  };
}

const MAX_SAVE_BYTES = 5_000_000;

export function decodePngOrJpegBase64(dataUrlOrBase64: unknown): {
  bytes: Buffer;
  mime: "image/png" | "image/jpeg";
} | null {
  if (typeof dataUrlOrBase64 !== "string" || dataUrlOrBase64.length < 32) return null;
  const match = dataUrlOrBase64.match(/^data:(image\/(?:png|jpeg));base64,(.+)$/i);
  const mime = (match?.[1]?.toLowerCase() ?? "image/png") as "image/png" | "image/jpeg";
  const b64 = match?.[2] ?? (dataUrlOrBase64.startsWith("data:") ? "" : dataUrlOrBase64);
  if (!b64 || (mime !== "image/png" && mime !== "image/jpeg")) return null;
  try {
    const bytes = Buffer.from(b64, "base64");
    if (bytes.length < 100 || bytes.length > MAX_SAVE_BYTES) return null;
    return { bytes, mime };
  } catch {
    return null;
  }
}
