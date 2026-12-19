export type DesignLayoutId = "classic" | "price-focus" | "editorial" | "promo" | "minimal";

export type DesignTemplate = {
  id: string;
  title: string;
  layout: DesignLayoutId;
  primaryColor: string;
  secondaryColor: string;
  textColor: string;
  slogan: string;
};

export const DESIGN_TEMPLATES: DesignTemplate[] = [
  {
    id: "vitrine-classique",
    title: "Vitrine classique",
    layout: "classic",
    primaryColor: "#0f172a",
    secondaryColor: "#38bdf8",
    textColor: "#f8fafc",
    slogan: "Disponible en boutique",
  },
  {
    id: "prix-fort",
    title: "Prix fort",
    layout: "price-focus",
    primaryColor: "#7f1d1d",
    secondaryColor: "#fbbf24",
    textColor: "#fff7ed",
    slogan: "Offre du moment",
  },
  {
    id: "editorial",
    title: "Éditorial",
    layout: "editorial",
    primaryColor: "#1e1b4b",
    secondaryColor: "#c4b5fd",
    textColor: "#faf5ff",
    slogan: "Sélection de la maison",
  },
  {
    id: "promo-flash",
    title: "Promo flash",
    layout: "promo",
    primaryColor: "#9f1239",
    secondaryColor: "#fb7185",
    textColor: "#fff1f2",
    slogan: "Jusqu'à épuisement",
  },
  {
    id: "minimal-boutique",
    title: "Minimal boutique",
    layout: "minimal",
    primaryColor: "#111827",
    secondaryColor: "#e5e7eb",
    textColor: "#f9fafb",
    slogan: "À découvrir sur place",
  },
  {
    id: "naturel",
    title: "Naturel",
    layout: "classic",
    primaryColor: "#14532d",
    secondaryColor: "#a3e635",
    textColor: "#f7fee7",
    slogan: "Fait maison",
  },
];

export function getDesignTemplate(id: string): DesignTemplate {
  return DESIGN_TEMPLATES.find((template) => template.id === id) ?? DESIGN_TEMPLATES[0]!;
}
