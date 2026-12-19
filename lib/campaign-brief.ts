export type CampaignBrief = {
  commerce: string;
  produit: string;
  objectif: string;
  budget: string;
  periode: string;
  publicCible: string;
};

export const CAMPAIGN_BRIEF_STORAGE_KEY = "commercia-campaign-brief";

export const EMPTY_CAMPAIGN_BRIEF: CampaignBrief = {
  commerce: "",
  produit: "",
  objectif: "",
  budget: "",
  periode: "",
  publicCible: "",
};

function clip(value: string, max: number) {
  return value.trim().slice(0, max);
}

export function normalizeCampaignBrief(input: Partial<CampaignBrief> | null | undefined): CampaignBrief {
  return {
    commerce: clip(input?.commerce ?? "", 80),
    produit: clip(input?.produit ?? "", 120),
    objectif: clip(input?.objectif ?? "", 160),
    budget: clip(input?.budget ?? "", 40),
    periode: clip(input?.periode ?? "", 80),
    publicCible: clip(input?.publicCible ?? "", 120),
  };
}

export function campaignBriefReady(brief: CampaignBrief) {
  return Boolean(brief.commerce && brief.produit && brief.objectif);
}

function query(params: Record<string, string>) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value.trim()) search.set(key, value.trim().slice(0, 500));
  }
  search.set("prefill", "1");
  return search.toString();
}

export type CampaignLink = {
  id: string;
  label: string;
  href: string;
  detail: string;
  minPlan: "free" | "premium" | "pro" | "business";
};

/** Real destinations already implemented. No fake campaign assets. */
export function campaignToolLinks(brief: CampaignBrief): CampaignLink[] {
  const normalized = normalizeCampaignBrief(brief);
  const visualDescription = [normalized.produit, normalized.objectif, normalized.periode]
    .filter(Boolean)
    .join(" · ");

  return [
    {
      id: "visuel",
      label: "Visuel promotionnel",
      href: `/studio/design?${query({
        commerce: normalized.commerce,
        produit: normalized.produit,
        texte: normalized.objectif,
        format: "Instagram carré",
      })}`,
      detail: "Ouvre Design Studio avec le brief prérempli.",
      minPlan: "premium",
    },
    {
      id: "story",
      label: "Format Story",
      href: `/studio/design?${query({
        commerce: normalized.commerce,
        produit: normalized.produit,
        texte: normalized.objectif,
        format: "Story",
      })}`,
      detail: "Même brief, format vertical.",
      minPlan: "premium",
    },
    {
      id: "plv",
      label: "Affiche PLV",
      href: `/studio/plv?${query({
        productName: normalized.produit,
        description: visualDescription,
        adCopy: normalized.objectif,
        storeName: normalized.commerce,
        support: "Affiche promotionnelle",
        format: "A3 portrait",
      })}`,
      detail: "Support imprimable relié au même produit.",
      minPlan: "premium",
    },
    {
      id: "instagram",
      label: "Texte Instagram",
      href: `/outils/instagram?${query({
        commerce: normalized.commerce,
        sujet: `${normalized.produit} — ${normalized.objectif}`,
        style: "Chaleureux",
      })}`,
      detail: "Texte d'accompagnement, pas le centre de la campagne.",
      minPlan: "free",
    },
    {
      id: "facebook",
      label: "Texte Facebook",
      href: `/outils/facebook?${query({
        commerce: normalized.commerce,
        sujet: `${normalized.produit} — ${normalized.objectif}`,
        style: "Chaleureux",
      })}`,
      detail: "Texte d'accompagnement Facebook.",
      minPlan: "free",
    },
    {
      id: "calendrier",
      label: "Planning 30 jours",
      href: `/outils/calendrier?${query({
        commerce: normalized.commerce,
        objectif: "Présenter les nouveautés",
        frequence: "3 posts / semaine",
      })}`,
      detail: "Ouvre le calendrier Pro. Le brief n'invente pas de publications.",
      minPlan: "pro",
    },
  ];
}

export type StoryboardScene = {
  index: number;
  title: string;
  visual: string;
  onScreen: string;
  duration: string;
};

/** Local storyboard from the merchant brief. This is not a generated video. */
export function buildStoryboard(brief: CampaignBrief): StoryboardScene[] {
  const normalized = normalizeCampaignBrief(brief);
  const shop = normalized.commerce || "votre commerce";
  const product = normalized.produit || "votre produit";
  const goal = normalized.objectif || "faire venir en boutique";
  const audience = normalized.publicCible || "votre clientèle locale";
  const period = normalized.periode || "cette période";

  return [
    {
      index: 1,
      title: "Accroche",
      visual: `Plan large de ${shop}, lumière de vitrine, entrée du client.`,
      onScreen: product,
      duration: "0–3 s",
    },
    {
      index: 2,
      title: "Produit",
      visual: `Gros plan de ${product}, matière et détail lisibles.`,
      onScreen: goal,
      duration: "3–8 s",
    },
    {
      index: 3,
      title: "Preuve boutique",
      visual: `Le produit en situation réelle dans ${shop}, destiné à ${audience}.`,
      onScreen: period,
      duration: "8–12 s",
    },
    {
      index: 4,
      title: "Appel",
      visual: `Retour façade ou comptoir, invitation à passer sur place.`,
      onScreen: `Passez chez ${shop}`,
      duration: "12–15 s",
    },
  ];
}

export function campaignSuggestions(brief: CampaignBrief): string[] {
  const normalized = normalizeCampaignBrief(brief);
  const tips: string[] = [];
  if (!normalized.publicCible) {
    tips.push("Précisez le public cible pour adapter le visuel et le ton.");
  }
  if (!normalized.periode) {
    tips.push("Indiquez une période pour relier l'affiche, le badge et le planning.");
  }
  if (normalized.budget) {
    tips.push(
      `Budget indiqué : ${normalized.budget}. Commercia n'achète aucun média et n'invente aucun retour sur investissement.`,
    );
  } else {
    tips.push("Le budget est facultatif. Aucune dépense publicitaire n'est déclenchée ici.");
  }
  tips.push("Reliez ensuite le même brief au visuel, à l'affiche et au texte d'accompagnement.");
  return tips;
}
