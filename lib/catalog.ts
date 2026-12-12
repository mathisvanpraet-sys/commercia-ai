export type PlanId = "free" | "premium" | "pro" | "business";

export type Field = {
  name: string;
  label: string;
  placeholder: string;
  type?: "text" | "textarea" | "select";
  options?: string[];
};

export type Tool = {
  slug: string;
  title: string;
  menu: string;
  summary: string;
  description: string;
  minPlan: PlanId;
  fields: Field[];
  listed?: boolean;
};

export type Plan = {
  id: PlanId;
  name: string;
  price: string;
  period: string;
  description: string;
  generations: number;
  features: string[];
  upcoming?: string[];
  highlighted?: boolean;
};

const rank: Record<PlanId, number> = { free: 0, premium: 1, pro: 2, business: 3 };

export const plans: Plan[] = [
  {
    id: "free",
    name: "Free",
    price: "0 €",
    period: "/ mois",
    description: "Pour essayer Commercia AI sur vos premières publications.",
    generations: 5,
    features: [
      "5 générations par mois",
      "Publications Instagram et Facebook",
      "Descriptions de produits",
      "Historique de vos créations",
    ],
  },
  {
    id: "premium",
    name: "Premium",
    price: "59,90 €",
    period: "/ mois",
    description: "Pour publier régulièrement et préparer vos offres.",
    generations: 80,
    highlighted: true,
    features: [
      "80 générations par mois",
      "Promotions commerciales",
      "Idées de vidéos TikTok",
      "Tous les outils Free",
    ],
  },
  {
    id: "pro",
    name: "Pro",
    price: "149,90 €",
    period: "/ mois",
    description: "Pour piloter le contenu de votre commerce sur toute la semaine.",
    generations: 300,
    features: [
      "300 générations par mois",
      "Calendrier de publications",
      "Assistant marketing",
      "Accès à tous les outils",
      "Limites adaptées à un usage intensif",
    ],
  },
  {
    id: "business",
    name: "Business",
    price: "299,90 €",
    period: "/ mois",
    description:
      "Pour un volume élevé chaque mois. Les outils sont les mêmes que Pro ; le multi-établissements n'est pas encore ouvert.",
    generations: 1000,
    features: [
      "1 000 générations par mois",
      "Tous les outils déjà disponibles (comme Pro)",
      "Instagram, Facebook, descriptions, promotions, TikTok, calendrier et Assistant",
    ],
    upcoming: [
      "Gestion de plusieurs établissements",
      "Plusieurs utilisateurs sur un même compte",
      "Outils marketing multi-établissements",
    ],
  },
];

export const tools: Tool[] = [
  {
    slug: "instagram",
    title: "Publications Instagram",
    menu: "Instagram",
    summary: "Un post court, visuel, prêt à coller sur Instagram.",
    description:
      "Indiquez votre commerce et le sujet. Commercia prépare une publication Instagram avec une accroche, un appel à l'action et des hashtags.",
    minPlan: "free",
    fields: [
      { name: "commerce", label: "Nom du commerce", placeholder: "Maison Albane" },
      { name: "sujet", label: "Produit ou actualité", placeholder: "Nouvelle collection de manteaux en laine" },
      {
        name: "style",
        label: "Ton",
        placeholder: "Élégant",
        type: "select",
        options: ["Élégant", "Chaleureux", "Direct", "Humoristique"],
      },
    ],
  },
  {
    slug: "facebook",
    title: "Publications Facebook",
    menu: "Facebook",
    summary: "Un texte un peu plus posé, adapté au fil Facebook.",
    description:
      "Décrivez ce que vous voulez annoncer. Commercia rédige une publication Facebook claire, avec une invitation à passer en boutique.",
    minPlan: "free",
    fields: [
      { name: "commerce", label: "Nom du commerce", placeholder: "Maison Albane" },
      { name: "sujet", label: "Produit ou actualité", placeholder: "Ouverture exceptionnelle dimanche" },
      {
        name: "style",
        label: "Ton",
        placeholder: "Chaleureux",
        type: "select",
        options: ["Élégant", "Chaleureux", "Direct", "Humoristique"],
      },
    ],
  },
  {
    slug: "publications",
    title: "Publications Instagram et Facebook",
    menu: "Publications",
    summary: "Des posts prêts à publier, dans le ton de votre commerce.",
    description:
      "Décrivez votre commerce et le produit à mettre en avant. Commercia rédige une publication claire, avec un appel à l'action et des hashtags.",
    minPlan: "free",
    listed: false,
    fields: [
      {
        name: "commerce",
        label: "Nom du commerce",
        placeholder: "Maison Albane",
      },
      {
        name: "sujet",
        label: "Produit ou actualité",
        placeholder: "Nouvelle collection de manteaux en laine",
      },
      {
        name: "reseau",
        label: "Réseau",
        placeholder: "Instagram",
        type: "select",
        options: ["Instagram", "Facebook"],
      },
      {
        name: "style",
        label: "Ton",
        placeholder: "Élégant",
        type: "select",
        options: ["Élégant", "Chaleureux", "Direct", "Humoristique"],
      },
    ],
  },
  {
    slug: "descriptions",
    title: "Descriptions de produits",
    menu: "Descriptions",
    summary: "Des fiches nettes, précises et faciles à lire.",
    description:
      "Transformez quelques détails produit en une description que vous pouvez coller sur votre site ou votre fiche.",
    minPlan: "free",
    fields: [
      {
        name: "commerce",
        label: "Nom du commerce",
        placeholder: "Atelier Novae",
      },
      {
        name: "produit",
        label: "Produit",
        placeholder: "Sac cabas en cuir végétal, camel",
      },
      {
        name: "details",
        label: "Détails utiles",
        placeholder: "Fabriqué en France, bandoulière amovible, doublure coton",
        type: "textarea",
      },
      {
        name: "canal",
        label: "Où sera-t-elle publiée ?",
        placeholder: "Site",
        type: "select",
        options: ["Site internet", "Fiche boutique", "Marketplace"],
      },
    ],
  },
  {
    slug: "promotions",
    title: "Création de promotions",
    menu: "Promotions",
    summary: "Une offre lisible, avec le bon appel à l'action.",
    description:
      "Précisez l'offre et sa durée. Commercia prépare le texte de la promotion, le titre et une phrase d'accroche.",
    minPlan: "premium",
    fields: [
      {
        name: "commerce",
        label: "Nom du commerce",
        placeholder: "Boulangerie du Parc",
      },
      {
        name: "offre",
        label: "Offre",
        placeholder: "Le deuxième café offert le matin",
      },
      {
        name: "duree",
        label: "Durée",
        placeholder: "Cette semaine",
      },
      {
        name: "canal",
        label: "Canal",
        placeholder: "Instagram",
        type: "select",
        options: ["Instagram", "Facebook", "Vitrine", "Newsletter"],
      },
    ],
  },
  {
    slug: "tiktok",
    title: "Idées de vidéos TikTok",
    menu: "Idées TikTok",
    summary: "Des concepts courts, filmables dans votre commerce.",
    description:
      "Obtenez trois idées de vidéos : l'accroche des premières secondes, le déroulé et le texte à l'écran.",
    minPlan: "premium",
    fields: [
      {
        name: "commerce",
        label: "Nom du commerce",
        placeholder: "Fleuriste Liseron",
      },
      {
        name: "sujet",
        label: "Sujet de la vidéo",
        placeholder: "Préparer un bouquet de saison en 30 secondes",
      },
      {
        name: "duree",
        label: "Durée visée",
        placeholder: "20 secondes",
        type: "select",
        options: ["15 secondes", "30 secondes", "45 secondes"],
      },
    ],
  },
  {
    slug: "calendrier",
    title: "Calendrier de publications",
    menu: "Calendrier",
    summary: "Sept jours de contenu, déjà structurés.",
    description:
      "Indiquez votre activité et l'objectif de la semaine. Commercia propose un post par jour, avec thème et canal suggéré.",
    minPlan: "pro",
    fields: [
      {
        name: "commerce",
        label: "Nom du commerce",
        placeholder: "Librairie Page ouverte",
      },
      {
        name: "activite",
        label: "Activité",
        placeholder: "Librairie indépendante de centre-ville",
      },
      {
        name: "objectif",
        label: "Objectif de la semaine",
        placeholder: "Faire venir en boutique",
        type: "select",
        options: [
          "Faire venir en boutique",
          "Présenter les nouveautés",
          "Lancer une offre",
          "Faire connaître le commerce",
        ],
      },
    ],
  },
  {
    slug: "assistant",
    title: "Assistant marketing",
    menu: "Assistant",
    summary: "Un plan d'actions concret pour votre commerce.",
    description:
      "Décrivez votre activité et votre objectif. Commercia propose un diagnostic, une stratégie courte et des actions réalisables cette semaine.",
    minPlan: "pro",
    fields: [
      {
        name: "commerce",
        label: "Nom du commerce",
        placeholder: "Épicerie du Marché",
      },
      {
        name: "activite",
        label: "Type d'activité",
        placeholder: "Épicerie fine de quartier",
      },
      {
        name: "objectif",
        label: "Objectif principal",
        placeholder: "Faire venir en boutique",
        type: "select",
        options: [
          "Faire venir en boutique",
          "Gagner en notoriété locale",
          "Vendre plus en ligne",
          "Fidéliser les clients",
          "Lancer une nouveauté",
        ],
      },
      {
        name: "besoin",
        label: "Contexte ou besoin",
        placeholder: "Peu de publications régulières, clientèle de quartier, envie de plus de passage le week-end",
        type: "textarea",
      },
      {
        name: "temps",
        label: "Temps disponible par semaine",
        placeholder: "2 heures",
        type: "select",
        options: ["30 minutes", "1 heure", "2 heures", "4 heures", "Une demi-journée"],
      },
    ],
  },
];

export function getTool(slug: string) {
  return tools.find((tool) => tool.slug === slug);
}

export function listedTools() {
  return tools.filter((tool) => tool.listed !== false);
}

export function getPlan(id: PlanId) {
  return plans.find((plan) => plan.id === id) ?? plans[0];
}

export function planAllows(plan: PlanId, required: PlanId) {
  return rank[plan] >= rank[required];
}

export function planName(id: PlanId) {
  return getPlan(id).name;
}

/** Badge / marketing label for the minimum plan required by a tool. */
export function minPlanLabel(minPlan: PlanId, style: "badge" | "marketing" = "badge") {
  if (minPlan === "free") return style === "marketing" ? "Dès Free" : "Inclus";
  if (minPlan === "premium") return "Premium";
  if (minPlan === "pro") return "Pro";
  return "Business";
}
