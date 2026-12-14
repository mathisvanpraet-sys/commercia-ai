import { AVIS_PLATFORMS, AVIS_TONES, type AvisInput, type AvisPlatform, type AvisTone } from "./types.ts";

function scrub(value: unknown, max: number) {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001F]/g, " ").trim().slice(0, max);
}

export function parseAvisInput(input: unknown): AvisInput | null {
  if (!input || typeof input !== "object") return null;
  const source = input as Record<string, unknown>;
  const review = scrub(source.review, 3500);
  if (review.length < 8) return null;

  const platformRaw = scrub(source.platform, 40) || "Autre";
  const platform = (AVIS_PLATFORMS as readonly string[]).includes(platformRaw)
    ? (platformRaw as AvisPlatform)
    : "Autre";

  const toneRaw = scrub(source.tone, 40) || "Professionnel";
  const tone = (AVIS_TONES as readonly string[]).includes(toneRaw)
    ? (toneRaw as AvisTone)
    : "Professionnel";

  const rating = scrub(source.rating, 8);
  if (rating && !["1", "2", "3", "4", "5", "1.0", "2.0", "3.0", "4.0", "5.0"].includes(rating) && !/^[1-5]([.,]\d)?$/.test(rating)) {
    return null;
  }

  return {
    review,
    companyName: scrub(source.companyName, 120),
    sector: scrub(source.sector, 80),
    customerName: scrub(source.customerName, 80),
    rating,
    platform,
    context: scrub(source.context, 500),
    tone,
  };
}
