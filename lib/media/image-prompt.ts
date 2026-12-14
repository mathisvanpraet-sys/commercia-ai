import { resolveImageFormat, resolveImageStyle } from "./image-formats.ts";

const SECTOR_CUES: Array<{ match: RegExp; cue: string }> = [
  {
    match: /restaurant|bistrot|brasserie|café|traiteur/i,
    cue: "hospitality plating cues, warm tabletop, appetizing food styling without fake garnish overload",
  },
  {
    match: /boulanger|pâtisserie|viennoiser/i,
    cue: "artisan bakery warmth, flour dust accents, golden crust textures, rustic wood or marble counter",
  },
  {
    match: /boucher|charcut|fromager/i,
    cue: "fresh counter display, honest food textures, clean hygiene cues, appetizing but not graphic",
  },
  {
    match: /épicerie|primeur|marché|alimentaire/i,
    cue: "fresh produce abundance, market stall honesty, vivid natural colors, tactile packaging",
  },
  {
    match: /vêt|mode|prêt-à-porter|boutique mode|fashion/i,
    cue: "apparel drape and fabric detail, flattering soft light, boutique fitting-room elegance",
  },
  {
    match: /décor|maison|intérieur|mobilier/i,
    cue: "interior lifestyle vignette, material close-ups, calm home atmosphere",
  },
  {
    match: /beauté|institut|coiff|spa|cosmétique/i,
    cue: "clean beauty aesthetic, soft glow, glass and ceramic props, serene spa mood",
  },
  {
    match: /fleur|horticul/i,
    cue: "botanical freshness, soft petal detail, natural daylight, gentle color harmony",
  },
  {
    match: /librair|papeter/i,
    cue: "cozy independent shop shelves, paper texture, quiet intellectual warmth",
  },
];

function sectorCue(description: string, produit: string) {
  const haystack = `${produit} ${description}`;
  for (const entry of SECTOR_CUES) {
    if (entry.match.test(haystack)) return entry.cue;
  }
  return "independent French local commerce, trustworthy neighborhood brand feel";
}

/**
 * Build a photography-first advertising prompt for OpenAI Images.
 * Prefer hybrid overlays in the product UI for exact prices/dates/slogans;
 * keep AI text sparse to avoid garbled lettering.
 */
export function buildImageAdPrompt(fields: Record<string, string>) {
  const format = resolveImageFormat(fields.format ?? "");
  const style = resolveImageStyle(fields.style?.trim() || "Photo produit réaliste");
  const produit = fields.produit?.trim() ?? "";
  const description = fields.description?.trim() ?? "";
  const prix = fields.prix?.trim() ?? "";
  const texte = fields.texte?.trim() ?? "";
  const commerce = fields.commerce?.trim() ?? "";
  const couleurs = fields.couleurs?.trim() ?? "";
  const ambiance = fields.ambiance?.trim() ?? "";
  const publicCible = fields.public?.trim() ?? "";

  const textInstruction = texte
    ? [
        `If any on-image typography is necessary, render ONLY this exact French copy with perfect spelling and clean kerning: « ${texte} ».`,
        "Prefer a short headline zone with high contrast; never invent extra slogans, URLs, or hashtags.",
        "Avoid tiny unreadable micro-text, watermark fonts, or deformed letters.",
      ].join(" ")
    : "Do not invent marketing slogans. At most show the product name if needed for clarity.";

  const priceInstruction = prix
    ? `If a price must appear, show exactly « ${prix} » as clean typography — never invent another amount.`
    : "Do not invent or display any price.";

  return [
    "Create a photorealistic commercial advertising visual for a French neighborhood business.",
    "Look like a real camera photo or professional product shoot — not generic AI collage art.",
    `Framing: ${format?.aspectHint ?? "square social ad"}.`,
    `Visual style: ${style.label} — ${style.directive}.`,
    commerce ? `Brand / shop context: ${commerce}.` : "",
    `Hero product: ${produit || "the featured product"}.`,
    description ? `Product facts (do not invent extras): ${description}.` : "",
    `Sector mood: ${sectorCue(description, produit)}.`,
    couleurs ? `Brand color accents to respect when natural: ${couleurs}.` : "",
    ambiance ? `Requested atmosphere: ${ambiance}.` : "",
    publicCible ? `Audience feel: ${publicCible}.` : "",
    priceInstruction,
    textInstruction,
    "Lighting: coherent photographic light with soft natural shadows; avoid flat CGI lighting.",
    "Materials: believable textures (fabric weave, glass refraction, food moisture, paper grain).",
    "Composition: clear hierarchy, balanced negative space, subject sharp, background uncluttered.",
    "Hands/faces only if essential and anatomically correct; otherwise prefer product-only staging.",
    "No platform logos, no watermarks, no QR codes, no fake certifications, no political content.",
    "No misshapen packaging, melted logos, extra limbs, or illegible labels.",
  ]
    .filter(Boolean)
    .join("\n");
}
