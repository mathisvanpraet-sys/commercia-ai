import type { PlvStyle } from "./types.ts";

export const PLV_SLOGAN_SUGGESTIONS = [
  "Profitez-en maintenant",
  "Offre limitée en magasin",
  "Nouveauté exclusive",
  "Le choix des connaisseurs",
  "Qualité à prix doux",
  "Venez découvrir",
  "Promo flash du week-end",
  "Fait maison, goût assuré",
  "Collection du moment",
  "Économisez dès aujourd'hui",
] as const;

export const PLV_PROMO_SUGGESTIONS = [
  "-20 %",
  "-30 %",
  "2 achetés = 1 offert",
  "Prix choc",
  "Soldes",
  "Offre du jour",
  "Remise fidélité",
  "Menu à prix fixe",
] as const;

export const PLV_COLOR_PRESETS: Record<
  PlvStyle,
  { primary: string; secondary: string; accent: string; mood: string }
> = {
  Moderne: { primary: "#0f172a", secondary: "#38bdf8", accent: "#f8fafc", mood: "Contemporain et net" },
  Élégant: { primary: "#1e1b4b", secondary: "#c4b5fd", accent: "#faf5ff", mood: "Raffiné et doux" },
  Minimaliste: { primary: "#111827", secondary: "#e5e7eb", accent: "#ffffff", mood: "Épuré et clair" },
  Premium: { primary: "#0b1020", secondary: "#f59e0b", accent: "#fff7ed", mood: "Haut de gamme" },
  Coloré: { primary: "#7c3aed", secondary: "#22d3ee", accent: "#fef3c7", mood: "Vif et attractif" },
  Commercial: { primary: "#b91c1c", secondary: "#fbbf24", accent: "#ffffff", mood: "Impact promo fort" },
  Festif: { primary: "#9f1239", secondary: "#f97316", accent: "#fef9c3", mood: "Célébration et énergie" },
  Professionnel: { primary: "#1e3a8a", secondary: "#93c5fd", accent: "#f8fafc", mood: "Sérieux et fiable" },
  Luxe: { primary: "#111827", secondary: "#d4af37", accent: "#f5f5f4", mood: "Luxe discret" },
  Naturel: { primary: "#14532d", secondary: "#a3e635", accent: "#fefce8", mood: "Frais et authentique" },
  Vintage: { primary: "#78350f", secondary: "#fcd34d", accent: "#fffbeb", mood: "Rétro et chaleureux" },
};

export function slogansForSupport(support: string): string[] {
  if (support === "Menu") {
    return ["Menu du jour", "Suggestion du chef", "Formule midi", "À savourer maintenant"];
  }
  if (support.includes("Étiquette") || support === "Stop-rayon") {
    return ["Prix spécial", "Bon plan", "Promo rayon", "À ne pas manquer"];
  }
  return [...PLV_SLOGAN_SUGGESTIONS];
}
