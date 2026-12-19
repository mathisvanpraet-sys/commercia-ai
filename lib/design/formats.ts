export type DesignFormatId =
  | "instagram-square"
  | "instagram-portrait"
  | "story"
  | "facebook"
  | "poster-a4"
  | "poster-a3";

export type DesignFormat = {
  id: DesignFormatId;
  label: string;
  channel: "Instagram" | "Facebook" | "Affiche";
  width: number;
  height: number;
  hint: string;
};

export const DESIGN_FORMATS: DesignFormat[] = [
  {
    id: "instagram-square",
    label: "Instagram carré",
    channel: "Instagram",
    width: 1080,
    height: 1080,
    hint: "Fil Instagram 1:1",
  },
  {
    id: "instagram-portrait",
    label: "Instagram portrait",
    channel: "Instagram",
    width: 1080,
    height: 1350,
    hint: "Fil Instagram 4:5",
  },
  {
    id: "story",
    label: "Story 9:16",
    channel: "Instagram",
    width: 1080,
    height: 1920,
    hint: "Story Instagram / Facebook",
  },
  {
    id: "facebook",
    label: "Facebook",
    channel: "Facebook",
    width: 1200,
    height: 630,
    hint: "Publication ou publicité paysage",
  },
  {
    id: "poster-a4",
    label: "Affiche A4",
    channel: "Affiche",
    width: 1240,
    height: 1754,
    hint: "Affiche imprimable A4",
  },
  {
    id: "poster-a3",
    label: "Affiche A3",
    channel: "Affiche",
    width: 1754,
    height: 2480,
    hint: "Affiche imprimable A3",
  },
];

export function getDesignFormat(id: string): DesignFormat {
  return DESIGN_FORMATS.find((format) => format.id === id) ?? DESIGN_FORMATS[0]!;
}

export function designFormatFromQuery(value: string | null | undefined): DesignFormatId {
  const raw = (value ?? "").trim().toLowerCase();
  if (!raw) return "instagram-square";
  if (raw.includes("story") || raw.includes("9:16")) return "story";
  if (raw.includes("facebook") || raw.includes("paysage")) return "facebook";
  if (raw.includes("a3")) return "poster-a3";
  if (raw.includes("a4") || raw.includes("affiche")) return "poster-a4";
  if (raw.includes("portrait") || raw.includes("4:5")) return "instagram-portrait";
  return "instagram-square";
}
