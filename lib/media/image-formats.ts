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
    aspectHint: "square 1:1 Instagram feed",
  },
  Facebook: {
    label: "Facebook",
    size: "1536x1024",
    width: 1536,
    height: 1024,
    aspectHint: "landscape Facebook feed post",
  },
  Story: {
    label: "Story",
    size: "1024x1536",
    width: 1024,
    height: 1536,
    aspectHint: "vertical 9:16 Instagram or Facebook Story",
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
    aspectHint: "landscape 3:2 banner",
  },
};

export const IMAGE_FORMAT_OPTIONS = Object.keys(IMAGE_FORMATS);

export const IMAGE_STYLE_OPTIONS = [
  "Photo produit réaliste",
  "Minimaliste",
  "Promo flash",
  "Luxe",
  "Artisanal / boutique",
] as const;

export function resolveImageFormat(label: string): ImageFormatSpec | null {
  return IMAGE_FORMATS[label] ?? null;
}
