/**
 * Representative Preview image briefs for controlled quality review.
 * Do NOT call OpenAI from this module — human confirmation required for paid generations.
 */

export type PreviewImageBrief = {
  id: string;
  sector: string;
  format: string;
  style: string;
  fields: Record<string, string>;
  overlayChecklist: string[];
  evaluate: string[];
};

/** OpenAI calculator-style estimates for gpt-image-2.5-flare (output tokens only). */
export const FLARE_HIGH_COST_USD: Record<string, number> = {
  "1024x1024": 0.0527,
  "1024x1536": 0.0412,
  "1536x1024": 0.0412,
};

export const PREVIEW_IMAGE_BRIEFS: PreviewImageBrief[] = [
  {
    id: "bakery",
    sector: "Boulangerie",
    format: "Instagram carré",
    style: "Gastronomie",
    fields: {
      commerce: "Boulangerie du Parc",
      produit: "Pain aux noix",
      description: "Boulangerie artisanale de quartier, croûte dorée",
      prix: "3,20 €",
      promo: "Frais du jour",
      date: "Ce matin",
      texte: "Cuit ce matin",
      format: "Instagram carré",
      style: "Gastronomie",
      ambiance: "Chaleureux artisanal",
      public: "Clientèle de quartier",
    },
    overlayChecklist: ["prix 3,20 € exact", "slogan lisible", "nom commerce"],
    evaluate: ["texture croûte", "vapeur/fraîcheur", "éclairage naturel", "pas de lettres IA"],
  },
  {
    id: "restaurant",
    sector: "Restaurant",
    format: "Facebook",
    style: "Photographie publicitaire premium",
    fields: {
      commerce: "Bistrot Clarisse",
      produit: "Plat du jour",
      description: "Restaurant de quartier, assiette soignée",
      prix: "16,90 €",
      promo: "Midi",
      date: "Du lundi au vendredi",
      texte: "Le plat du jour vous attend",
      format: "Facebook",
      style: "Photographie publicitaire premium",
      ambiance: "Élégant convivial",
      public: "Déjeuner local",
    },
    overlayChecklist: ["prix 16,90 €", "bandeau bas", "contraste mobile"],
    evaluate: ["assiette appétissante", "profondeur de champ", "ombres naturelles", "espace overlay"],
  },
  {
    id: "fashion",
    sector: "Vêtements",
    format: "Instagram portrait",
    style: "Lifestyle commercial",
    fields: {
      commerce: "Atelier Mode",
      produit: "Manteau laine camel",
      description: "Boutique de vêtements prêt-à-porter",
      prix: "189 €",
      promo: "Nouvelle collection",
      date: "",
      texte: "Matières douces, coupe nette",
      format: "Instagram portrait",
      style: "Lifestyle commercial",
      couleurs: "Camel, ivoire",
      ambiance: "Élégant",
      public: "25-45 ans",
    },
    overlayChecklist: ["prix 189 €", "portrait safe margins"],
    evaluate: ["tissu crédible", "plis naturels", "mains/corps si présents", "fond non saturé"],
  },
  {
    id: "grocery",
    sector: "Épicerie",
    format: "Carré",
    style: "Ambiance boutique",
    fields: {
      commerce: "Épicerie du Marché",
      produit: "Panier de saison",
      description: "Épicerie fine alimentaire de proximité",
      prix: "24,90 €",
      promo: "-10 %",
      date: "Jusqu'à dimanche",
      texte: "Le goût du marché",
      format: "Carré",
      style: "Ambiance boutique",
      ambiance: "Frais et coloré",
      public: "Familles du quartier",
    },
    overlayChecklist: ["badge -10 %", "prix exact", "date"],
    evaluate: ["couleurs produce", "pas d'emballage déformé", "composition nette"],
  },
  {
    id: "beauty",
    sector: "Beauté",
    format: "Story",
    style: "Minimaliste haut de gamme",
    fields: {
      commerce: "Institut Lumière",
      produit: "Soin visage découverte",
      description: "Institut de beauté",
      prix: "49 €",
      promo: "1re visite",
      date: "Sur rendez-vous",
      texte: "Réservez votre soin",
      format: "Story",
      style: "Minimaliste haut de gamme",
      couleurs: "Rose poudré, blanc",
      ambiance: "Spa calme",
      public: "Clientèle institut",
    },
    overlayChecklist: ["story 9:16", "texte hors zones UI", "prix 49 €"],
    evaluate: ["matières verre/céramique", "lumière douce", "minimalisme", "lisibilité story"],
  },
];

export function estimatePreviewBatchCostUsd(briefs = PREVIEW_IMAGE_BRIEFS) {
  let total = 0;
  const lines = briefs.map((brief) => {
    const size =
      brief.format.includes("Story") || brief.format.includes("portrait")
        ? "1024x1536"
        : brief.format.includes("Facebook") || brief.format.includes("Paysage") || brief.format.includes("Bannière")
          ? "1536x1024"
          : "1024x1024";
    const cost = FLARE_HIGH_COST_USD[size] ?? 0.0527;
    total += cost;
    return { id: brief.id, size, costUsd: cost };
  });
  return {
    model: "gpt-image-2.5-flare",
    quality: "high",
    complexity: "high",
    count: briefs.length,
    lines,
    /** Output-token estimate only; prompt text adds a few cents at most. */
    estimatedTotalUsd: Number(total.toFixed(4)),
    note: "Estimations OpenAI calculator (output). Confirmation humaine requise avant appels payants.",
  };
}
