import type { Creation } from "./account.ts";

export type IntelligenceSnapshot = {
  creationsTotal: number;
  imageCreations: number;
  textCreations: number;
  demoCreations: number;
  calendarsTotal: number;
  campaignsTotal: number | null;
  campaignsAvailable: boolean;
  plannedPosts: number | null;
  salesPerformance: null;
  salesNote: string;
};

export function summarizeCreations(creations: Creation[]) {
  const imageCreations = creations.filter(
    (item) => item.kind === "image" || Boolean(item.imageUrl),
  ).length;
  return {
    creationsTotal: creations.length,
    imageCreations,
    textCreations: creations.length - imageCreations,
    demoCreations: creations.filter((item) => item.demo).length,
  };
}

export function buildIntelligenceSnapshot(input: {
  creations: Creation[];
  calendars: Array<{ id: string }>;
  campaigns: Array<{ id: string }> | null;
  plannedPosts?: number | null;
}): IntelligenceSnapshot {
  const creations = summarizeCreations(input.creations);
  return {
    ...creations,
    calendarsTotal: input.calendars.length,
    campaignsTotal: input.campaigns ? input.campaigns.length : null,
    campaignsAvailable: input.campaigns !== null,
    plannedPosts: input.plannedPosts ?? null,
    salesPerformance: null,
    salesNote: "Données de ventes non disponibles. Aucune statistique n'est inventée.",
  };
}

export function intelligenceRecommendations(snapshot: IntelligenceSnapshot) {
  const tips: Array<{ text: string; href: string }> = [];
  if (snapshot.creationsTotal === 0) {
    tips.push({
      text: "Aucune création enregistrée. Commencez par un studio, puis retrouvez le résultat dans la bibliothèque.",
      href: "/studio/social",
    });
  }
  if (snapshot.imageCreations === 0) {
    tips.push({
      text: "Aucun visuel dans la bibliothèque. Les images démarrent avec Premium.",
      href: "/studio/design",
    });
  }
  if (snapshot.calendarsTotal === 0) {
    tips.push({
      text: "Aucun calendrier enregistré. Le planning 30 jours est disponible à partir de Pro.",
      href: "/studio/calendar",
    });
  }
  if (snapshot.campaignsAvailable && snapshot.campaignsTotal === 0) {
    tips.push({
      text: "Aucune campagne Business enregistrée pour le moment.",
      href: "/studio/campaigns",
    });
  }
  if (!snapshot.campaignsAvailable) {
    tips.push({
      text: "Les campagnes d'équipe ne sont lisibles qu'avec l'offre Business.",
      href: "/tarifs",
    });
  }
  tips.push({
    text: snapshot.salesNote,
    href: "/intelligence",
  });
  return tips.slice(0, 5);
}
