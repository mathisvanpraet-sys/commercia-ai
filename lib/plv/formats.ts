import type { OpenAIImageSize } from "../media/image-formats.ts";

export type PlvFormatCategory = "print" | "social" | "label";

export type PlvFormatSpec = {
  id: string;
  label: string;
  category: PlvFormatCategory;
  /** Physical size in millimeters (print/labels). */
  widthMm: number;
  heightMm: number;
  /** Export raster size (print-oriented ~150–200 dpi). */
  exportWidth: number;
  exportHeight: number;
  /** Closest OpenAI size for the AI background. */
  openaiSize: OpenAIImageSize;
  /** Bleed in mm (print). */
  bleedMm: number;
  /** Safe margin inside trim in mm. */
  safeMm: number;
};

/** Professional PLV / social / label formats. */
export const PLV_FORMATS: Record<string, PlvFormatSpec> = {
  "A4 portrait": {
    id: "A4 portrait",
    label: "A4 portrait",
    category: "print",
    widthMm: 210,
    heightMm: 297,
    exportWidth: 1240,
    exportHeight: 1754,
    openaiSize: "1024x1536",
    bleedMm: 3,
    safeMm: 10,
  },
  "A4 paysage": {
    id: "A4 paysage",
    label: "A4 paysage",
    category: "print",
    widthMm: 297,
    heightMm: 210,
    exportWidth: 1754,
    exportHeight: 1240,
    openaiSize: "1536x1024",
    bleedMm: 3,
    safeMm: 10,
  },
  "A3 portrait": {
    id: "A3 portrait",
    label: "A3 portrait",
    category: "print",
    widthMm: 297,
    heightMm: 420,
    exportWidth: 1754,
    exportHeight: 2480,
    openaiSize: "1024x1536",
    bleedMm: 3,
    safeMm: 12,
  },
  "A3 paysage": {
    id: "A3 paysage",
    label: "A3 paysage",
    category: "print",
    widthMm: 420,
    heightMm: 297,
    exportWidth: 2480,
    exportHeight: 1754,
    openaiSize: "1536x1024",
    bleedMm: 3,
    safeMm: 12,
  },
  A5: {
    id: "A5",
    label: "A5",
    category: "print",
    widthMm: 148,
    heightMm: 210,
    exportWidth: 874,
    exportHeight: 1240,
    openaiSize: "1024x1536",
    bleedMm: 2,
    safeMm: 8,
  },
  "Format personnalisé": {
    id: "Format personnalisé",
    label: "Format personnalisé",
    category: "print",
    widthMm: 200,
    heightMm: 200,
    exportWidth: 1200,
    exportHeight: 1200,
    openaiSize: "1024x1024",
    bleedMm: 2,
    safeMm: 8,
  },
  "Carré 1:1": {
    id: "Carré 1:1",
    label: "Carré 1:1",
    category: "social",
    widthMm: 108,
    heightMm: 108,
    exportWidth: 1080,
    exportHeight: 1080,
    openaiSize: "1024x1024",
    bleedMm: 0,
    safeMm: 48,
  },
  "Story 9:16": {
    id: "Story 9:16",
    label: "Story 9:16",
    category: "social",
    widthMm: 108,
    heightMm: 192,
    exportWidth: 1080,
    exportHeight: 1920,
    openaiSize: "1024x1536",
    bleedMm: 0,
    safeMm: 64,
  },
  "Portrait 4:5": {
    id: "Portrait 4:5",
    label: "Portrait 4:5",
    category: "social",
    widthMm: 108,
    heightMm: 135,
    exportWidth: 1080,
    exportHeight: 1350,
    openaiSize: "1024x1536",
    bleedMm: 0,
    safeMm: 48,
  },
  "Paysage 16:9": {
    id: "Paysage 16:9",
    label: "Paysage 16:9",
    category: "social",
    widthMm: 192,
    heightMm: 108,
    exportWidth: 1920,
    exportHeight: 1080,
    openaiSize: "1536x1024",
    bleedMm: 0,
    safeMm: 48,
  },
  "Petit format": {
    id: "Petit format",
    label: "Petit format",
    category: "label",
    widthMm: 70,
    heightMm: 50,
    exportWidth: 700,
    exportHeight: 500,
    openaiSize: "1536x1024",
    bleedMm: 1,
    safeMm: 4,
  },
  "Format rayon": {
    id: "Format rayon",
    label: "Format rayon",
    category: "label",
    widthMm: 100,
    heightMm: 70,
    exportWidth: 1000,
    exportHeight: 700,
    openaiSize: "1536x1024",
    bleedMm: 1,
    safeMm: 5,
  },
  "Format prix": {
    id: "Format prix",
    label: "Format prix",
    category: "label",
    widthMm: 60,
    heightMm: 40,
    exportWidth: 600,
    exportHeight: 400,
    openaiSize: "1536x1024",
    bleedMm: 1,
    safeMm: 4,
  },
  "Étiquette personnalisée": {
    id: "Étiquette personnalisée",
    label: "Étiquette personnalisée",
    category: "label",
    widthMm: 90,
    heightMm: 90,
    exportWidth: 900,
    exportHeight: 900,
    openaiSize: "1024x1024",
    bleedMm: 1,
    safeMm: 5,
  },
};

export const PLV_FORMAT_OPTIONS = Object.keys(PLV_FORMATS);

export function resolvePlvFormat(label: string): PlvFormatSpec | null {
  return PLV_FORMATS[label] ?? null;
}

export function formatsForSupport(support: string): string[] {
  if (support === "Étiquette de prix" || support === "Stop-rayon") {
    return PLV_FORMAT_OPTIONS.filter((id) => PLV_FORMATS[id].category === "label");
  }
  if (support === "Flyer" || support === "Menu") {
    return ["A5", "A4 portrait", "A4 paysage", "Carré 1:1", "Portrait 4:5"];
  }
  return PLV_FORMAT_OPTIONS.filter((id) => {
    const cat = PLV_FORMATS[id].category;
    return cat === "print" || cat === "social";
  });
}
