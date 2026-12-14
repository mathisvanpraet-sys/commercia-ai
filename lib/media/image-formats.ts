/** Maps UI format labels to OpenAI Images API size enums. */

export type OpenAIImageSize = "1024x1024" | "1024x1536" | "1536x1024";

export type ImageFormatSpec = {
  label: string;
  size: OpenAIImageSize;
  width: number;
  height: number;
  aspectHint: string;
};

export const IMAGE_FORMATS: Record<string, ImageFormatSpec> = {
  "Instagram carré": {
    label: "Instagram carré",
    size: "1024x1024",
    width: 1024,
    height: 1024,
    aspectHint: "square 1:1 Instagram feed, subject centered with breathing room",
  },
  "Instagram portrait": {
    label: "Instagram portrait",
    size: "1024x1536",
    width: 1024,
    height: 1536,
    aspectHint: "vertical 4:5 Instagram portrait feed",
  },
  Facebook: {
    label: "Facebook",
    size: "1536x1024",
    width: 1536,
    height: 1024,
    aspectHint: "landscape Facebook feed post, readable on desktop and mobile",
  },
  Story: {
    label: "Story",
    size: "1024x1536",
    width: 1024,
    height: 1536,
    aspectHint: "vertical 9:16 Instagram or Facebook Story, safe margins for UI chrome",
  },
  "Bannière promo": {
    label: "Bannière promo",
    size: "1536x1024",
    width: 1536,
    height: 1024,
    aspectHint: "wide promotional banner, strong focal product left or center",
  },
  Carré: {
    label: "Carré",
    size: "1024x1024",
    width: 1024,
    height: 1024,
    aspectHint: "square 1:1 social ad",
  },
  Paysage: {
    label: "Paysage",
    size: "1536x1024",
    width: 1536,
    height: 1024,
    aspectHint: "landscape 3:2 commercial banner",
  },
};

export const IMAGE_FORMAT_OPTIONS = Object.keys(IMAGE_FORMATS);

/** Distinct commercial photography styles — each expands into prompt directives. */
export const IMAGE_STYLE_OPTIONS = [
  "Photographie publicitaire premium",
  "Photo produit réaliste",
  "Studio professionnel",
  "Gastronomie",
  "Lifestyle commercial",
  "Minimaliste haut de gamme",
  "Éditorial",
  "Promo commerciale",
  "Ambiance boutique",
  "Photographie naturelle",
] as const;

export type ImageStyleOption = (typeof IMAGE_STYLE_OPTIONS)[number];

const STYLE_DIRECTIVES: Record<string, string> = {
  "Photographie publicitaire premium":
    "premium advertising photography, cinematic controlled lighting, shallow depth of field, magazine-quality color grade, polished but believable",
  "Photo produit réaliste":
    "realistic product photography on a clean surface, natural softbox lighting, accurate materials and textures, catalog honesty",
  "Studio professionnel":
    "professional studio setup, seamless backdrop, precise key and fill lights, crisp edges, commercial catalog look",
  Gastronomie:
    "food photography, appetizing steam or freshness cues when relevant, natural props, warm directional light, shallow depth of field on the hero dish",
  "Lifestyle commercial":
    "lifestyle commercial scene suggesting real use, authentic environment, natural interaction without forced poses, soft daylight",
  "Minimaliste haut de gamme":
    "minimal luxury composition, negative space, restrained palette, one hero product, elegant quiet sophistication",
  Éditorial:
    "editorial magazine still, intentional asymmetry, storytelling props, refined color grading, fashion/home editorial feel",
  "Promo commerciale":
    "bold promotional retail visual, clear focal product, high contrast for social feeds, energetic but not cluttered",
  "Ambiance boutique":
    "independent shop atmosphere, warm interior light, tactile materials of a real boutique, inviting local commerce mood",
  "Photographie naturelle":
    "natural daylight photography, honest textures, gentle shadows, documentary realism, no heavy CGI look",
};

/** Legacy UI labels mapped to the closest current style. */
const STYLE_ALIASES: Record<string, string> = {
  Minimaliste: "Minimaliste haut de gamme",
  "Promo flash": "Promo commerciale",
  Luxe: "Photographie publicitaire premium",
  "Artisanal / boutique": "Ambiance boutique",
};

export function resolveImageStyle(label: string): { label: string; directive: string } {
  const normalized = STYLE_ALIASES[label] ?? label;
  const directive =
    STYLE_DIRECTIVES[normalized] ??
    STYLE_DIRECTIVES["Photo produit réaliste"];
  return { label: normalized, directive };
}

export function resolveImageFormat(label: string): ImageFormatSpec | null {
  return IMAGE_FORMATS[label] ?? null;
}
