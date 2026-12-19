import {
  IMAGE_QUOTAS,
  TEXT_QUOTAS,
  VIDEO_QUOTAS,
  getToolAccess,
  planAllows as accessPlanAllows,
  type PlanId,
} from "./billing/plan-access.ts";
import { IMAGE_FORMAT_OPTIONS, IMAGE_STYLE_OPTIONS } from "./media/image-formats.ts";

export type { PlanId };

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

export const plans: Plan[] = [
  {
    id: "free",
    name: "Free",
    price: "0 €",
    period: "/ mois",
    description: "Découverte de la plateforme et présentation des studios.",
    generations: TEXT_QUOTAS.free,
    features: [
      `${TEXT_QUOTAS.free} générations texte par mois`,
      "Social Studio en découverte",
      "Bibliothèque et Intelligence",
      "Textes d'accompagnement Instagram et Facebook",
    ],
  },
  {
    id: "premium",
    name: "Premium",
    price: "59,90 €",
    period: "/ mois",
    description: "Création marketing visuelle pour commerçants indépendants.",
    generations: TEXT_QUOTAS.premium,
    highlighted: true,
    features: [
      `${TEXT_QUOTAS.premium} générations texte par mois`,
      `${IMAGE_QUOTAS.premium} générations image par mois`,
      "AI Design Studio et AI PLV Studio",
      "Campaign Studio : campagnes personnelles enregistrables sur cet appareil",
      "Avis clients et textes d'accompagnement",
      "Tous les accès Free",
    ],
  },
  {
    id: "pro",
    name: "Pro",
    price: "149,90 €",
    period: "/ mois",
    description: "Studio marketing avancé, calendrier et campagnes commerciales.",
    generations: TEXT_QUOTAS.pro,
    features: [
      `${TEXT_QUOTAS.pro} générations texte par mois`,
      `${IMAGE_QUOTAS.pro} images par mois`,
      "Smart Marketing Calendar et Assistant",
      "AI Video Studio : storyboards, sans vidéo générée",
      "Tous les accès Premium",
    ],
    upcoming: [`Vidéos IA (quota ${VIDEO_QUOTAS.pro}/mois réservé)`],
  },
  {
    id: "business",
    name: "Business",
    price: "299,90 €",
    period: "/ mois",
    description:
      "Quotas Business. Le pilotage multi-établissements et équipe reste en développement.",
    generations: TEXT_QUOTAS.business,
    features: [
      `${TEXT_QUOTAS.business} générations texte par mois`,
      `${IMAGE_QUOTAS.business} images par mois`,
      "Tous les accès Pro",
    ],
    upcoming: [
      "Business Center : établissements et équipe",
      "Campagnes d'équipe enregistrées",
      "Bibliothèque et calendrier centralisés",
      `Vidéos IA (quota ${VIDEO_QUOTAS.business}/mois réservé)`,
      "Connexion boutique Shopify (app officielle)",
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
      "Indiquez votre commerce et le sujet (fournée, plat du jour, coupe, arrivage…). Commercia prépare une publication Instagram avec une accroche, un appel à l'action et des hashtags.",
    minPlan: "free",
    fields: [
      { name: "commerce", label: "Nom du commerce", placeholder: "Boulangerie du Parc" },
      { name: "sujet", label: "Produit ou actualité", placeholder: "Fournée du matin, plat du jour, nouvelle coupe…" },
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
      { name: "commerce", label: "Nom du commerce", placeholder: "Bistrot Clarisse" },
      { name: "sujet", label: "Produit ou actualité", placeholder: "Plat du jour, fournée, nouvelle coupe…" },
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
    fields: [
      {
        name: "commerce",
        label: "Nom du commerce",
        placeholder: "Salon Camille",
      },
      {
        name: "sujet",
        label: "Produit ou actualité",
        placeholder: "Arrivage de saison, fournée, plat du jour…"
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
    title: "Calendrier marketing IA",
    menu: "Calendrier marketing IA",
    summary: "Planning éditorial intelligent sur 30 jours.",
    description:
      "Renseignez votre activité et générez un calendrier marketing de 30 jours : publications, campagnes, statuts, exports et liens vers Instagram, visuels et PLV.",
    minPlan: getToolAccess("calendrier")?.minPlan ?? "pro",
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
        label: "Objectif",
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
  {
    slug: "visuels",
    title: "Créateur de visuels publicitaires",
    menu: "Visuels IA",
    summary: "Visuels publicitaires pour Instagram, Facebook et stories.",
    description:
      "Décrivez votre produit, choisissez le format et le style. L'image est générée par IA (sans texte approximatif), puis vous composez prix, slogan et dates exacts en overlay. Le quota image n'est débité qu'après une génération réussie.",
    minPlan: getToolAccess("visuels")?.minPlan ?? "premium",
    fields: [
      { name: "commerce", label: "Nom du commerce", placeholder: "Épicerie du Marché" },
      { name: "produit", label: "Nom du produit", placeholder: "Sac cabas camel" },
      {
        name: "description",
        label: "Description",
        placeholder: "Cuir végétal, fabriqué en France",
        type: "textarea",
      },
      { name: "prix", label: "Prix exact (overlay)", placeholder: "89 €" },
      {
        name: "promo",
        label: "Badge promo (overlay)",
        placeholder: "-20 %",
      },
      {
        name: "date",
        label: "Date / validité (overlay)",
        placeholder: "Jusqu'au dimanche",
      },
      {
        name: "texte",
        label: "Slogan exact (overlay)",
        placeholder: "Offre de saison",
        type: "textarea",
      },
      {
        name: "couleurs",
        label: "Couleurs de marque",
        placeholder: "Camel, ivoire, noir",
      },
      {
        name: "ambiance",
        label: "Ambiance",
        placeholder: "Élégant et chaleureux",
      },
      {
        name: "public",
        label: "Public visé",
        placeholder: "Clientèle locale 25-45 ans",
      },
      {
        name: "format",
        label: "Format",
        placeholder: "Instagram carré",
        type: "select",
        options: [...IMAGE_FORMAT_OPTIONS],
      },
      {
        name: "style",
        label: "Style photographique",
        placeholder: "Photo produit réaliste",
        type: "select",
        options: [...IMAGE_STYLE_OPTIONS],
      },
    ],
  },
  {
    slug: "plv",
    title: "Affiches & PLV IA",
    menu: "Affiches & PLV IA",
    summary: "Affiches, étiquettes, stop-rayons et supports magasin prêts à imprimer.",
    description:
      "Créez une affiche professionnelle en quelques étapes : fond IA, textes et prix exacts, édition, export PNG/JPEG/PDF. Une génération enregistrée consomme 1 crédit image.",
    minPlan: getToolAccess("plv")?.minPlan ?? "premium",
    fields: [
      { name: "productName", label: "Nom du produit", placeholder: "Pain spécial aux noix" },
      {
        name: "adCopy",
        label: "Texte publicitaire",
        placeholder: "Offre limitée en magasin",
        type: "textarea",
      },
      {
        name: "format",
        label: "Format",
        placeholder: "A3 portrait",
        type: "select",
        options: [
          "A4 portrait",
          "A4 paysage",
          "A3 portrait",
          "A3 paysage",
          "A5",
          "Carré 1:1",
          "Story 9:16",
          "Format prix",
        ],
      },
    ],
  },
  {
    slug: "avis",
    title: "Assistant Avis Clients IA",
    menu: "Avis clients",
    summary: "Analysez un avis et obtenez trois réponses professionnelles.",
    description:
      "Collez un avis client, analysez le sentiment et générez trois propositions de réponse adaptées (positif, négatif ou mitigé). Améliorez, traduisez et copiez — aucune publication automatique.",
    minPlan: getToolAccess("avis")?.minPlan ?? "premium",
    fields: [
      {
        name: "review",
        label: "Avis client",
        placeholder: "Très bon accueil, mais délai un peu long…",
        type: "textarea",
      },
      {
        name: "tone",
        label: "Ton",
        placeholder: "Professionnel",
        type: "select",
        options: [
          "Professionnel",
          "Chaleureux",
          "Concis",
          "Commercial",
          "Élégant",
          "Empathique",
          "Direct",
          "Humoristique",
        ],
      },
    ],
  },
  {
    slug: "videos",
    title: "Vidéos publicitaires IA",
    menu: "Vidéos IA",
    summary: "Vidéos promotionnelles — indisponibles pour le moment.",
    description:
      "La génération vidéo n'est pas encore ouverte. Aucun rendu fictif n'est proposé et aucun crédit vidéo n'est débité.",
    minPlan: getToolAccess("videos")?.minPlan ?? "pro",
    fields: [
      {
        name: "description",
        label: "Description de la vidéo",
        placeholder: "Ambiance chaleureuse, vitrine du week-end, focus produits locaux…",
        type: "textarea",
      },
      { name: "sector", label: "Secteur", placeholder: "Boulangerie, mode, restaurant…" },
      { name: "commerceType", label: "Type de commerce", placeholder: "Boutique de proximité" },
      { name: "objective", label: "Objectif marketing", placeholder: "Trafic en magasin" },
      { name: "tone", label: "Ton", placeholder: "Chaleureux, premium…" },
      { name: "style", label: "Style visuel", placeholder: "Photoréaliste, cinéma léger…" },
      { name: "produit", label: "Produit ou offre", placeholder: "Menu du jour -20 %" },
      {
        name: "format",
        label: "Format",
        placeholder: "Vertical 9:16",
        type: "select",
        options: ["Vertical 9:16", "Carré 1:1", "Horizontal 16:9"],
      },
    ],
  },
  {
    slug: "shopify",
    title: "Connexion Shopify",
    menu: "Shopify",
    summary: "Connexion boutique indisponible pour le moment. Aucune lecture ni publication Shopify.",
    description:
      "La connexion Shopify n'est pas encore ouverte. Aucune boutique n'est lue ni modifiée tant que l'application officielle n'est pas activée.",
    minPlan: getToolAccess("shopify")?.minPlan ?? "business",
    fields: [
      {
        name: "boutique",
        label: "Domaine boutique",
        placeholder: "ma-boutique.myshopify.com",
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
  return accessPlanAllows(plan, required);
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
