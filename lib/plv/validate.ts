import { resolvePlvFormat } from "./formats.ts";
import { PLV_STYLES, PLV_SUPPORTS, type PlvFields, type PlvStyle, type PlvSupport } from "./types.ts";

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

  return {
    support,
    format,
    productName,
    description: scrub(source.description, 500),
    priceOriginal: scrub(source.priceOriginal, 40),
    pricePromo: scrub(source.pricePromo, 40),
    discountPercent: scrub(source.discountPercent, 12),
    dateStart: scrub(source.dateStart, 40),
    dateEnd: scrub(source.dateEnd, 40),
    storeName: scrub(source.storeName, 120),
    adCopy,
    companyName: scrub(source.companyName, 120),
    primaryColor,
    secondaryColor,
    style,
    mood: scrub(source.mood, 120),
  };
}

export function parsePlvLayoutPatch(input: unknown) {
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
  if (![primaryColor, secondaryColor, accentColor].every(isHexColor)) return null;

  const align = str("contentAlign", 12);
  if (align !== "left" && align !== "center" && align !== "right") return null;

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
    panelOpacity: Math.min(0.95, Math.max(0.35, num("panelOpacity", 0.82))),
    contentAlign: align as "left" | "center" | "right",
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
