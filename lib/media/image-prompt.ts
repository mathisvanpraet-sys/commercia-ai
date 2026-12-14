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
    match: /vêt|mode|prêt-à-porter|boutique mode|fashion|manteau|laine/i,
    cue: "apparel drape and fabric detail, flattering soft light, boutique fitting-room elegance",
  },
  {
    match: /décor|maison|intérieur|mobilier/i,
    cue: "interior lifestyle vignette, material close-ups, calm home atmosphere",
  },
  {
    match: /beauté|institut|coiff|spa|cosmétique|sérum/i,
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
 * Photography-first prompt. Exact commercial copy (price, slogan, dates) is
 * composed later via canvas overlay — the model must not invent lettering.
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
    // Hybrid pipeline: typography is composited in-app with exact strings.
    "HYBRID TEXT PIPELINE (critical):",
    "- Leave clean negative space in the lower third (and optionally upper band) for a later exact text overlay.",
    "- Do NOT render prices, slogans, dates, URLs, hashtags, or shop names as letters in the image.",
    "- Do NOT invent any commercial copy. Typography will be added deterministically after generation.",
    prix ? `Reference price for merchandising mood only (do not paint digits): ${prix}.` : "",
    texte ? `Marketing intent for composition mood only (do not paint words): ${texte}.` : "",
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
