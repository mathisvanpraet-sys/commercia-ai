import { planAllows, type PlanId } from "./billing/plan-access.ts";

export type StudioId =
  | "design"
  | "plv"
  | "video"
  | "social"
  | "campaigns"
  | "calendar"
  | "intelligence"
  | "business";

export type StudioAvailability = "operational" | "partial" | "unavailable";

export type StudioDefinition = {
  id: StudioId;
  href: string;
  title: string;
  menu: string;
  summary: string;
  minPlan: PlanId;
  availability: StudioAvailability;
  /** Honest product note shown in the studio header. */
  note: string;
};

/**
 * Applied access for this transformation.
 * Quotas and Stripe prices stay unchanged.
 * New premium studios are not opened on Free.
 */
export const STUDIOS: StudioDefinition[] = [
  {
    id: "design",
    href: "/studio/design",
    title: "AI Design Studio",
    menu: "Design Studio",
    summary: "Affiches, visuels promotionnels, publicités et formats réseaux.",
    minPlan: "premium",
    availability: "operational",
    note: "Composition locale : modèles, formats, couleurs, aperçu et export PNG. Aucune image IA n'est générée dans ce studio.",
  },
  {
    id: "plv",
    href: "/studio/plv",
    title: "AI PLV Studio",
    menu: "PLV Studio",
    summary: "Affiches de rayon, vitrine, étiquettes et formats imprimables.",
    minPlan: "premium",
    availability: "operational",
    note: "Affiches, étiquettes et supports de prix composables sans IA, avec aperçu et export imprimable.",
  },
  {
    id: "video",
    href: "/studio/video",
    title: "AI Video Studio",
    menu: "Video Studio",
    summary: "Concepts, storyboards et scénarios visuels. Aucune vidéo générée.",
    minPlan: "pro",
    availability: "partial",
    note: "Seul un storyboard est produit. La génération vidéo reste indisponible.",
  },
  {
    id: "social",
    href: "/studio/social",
    title: "Social Media Studio",
    menu: "Social Studio",
    summary: "Créations visuelles, calendrier et bibliothèque pour les réseaux.",
    minPlan: "free",
    availability: "operational",
    note: "Les textes restent des éléments secondaires. Les visuels démarrent en Premium.",
  },
  {
    id: "campaigns",
    href: "/studio/campaigns",
    title: "Campaign Studio",
    menu: "Campaign Studio",
    summary: "Brief unique relié aux visuels, PLV, publications et planning.",
    minPlan: "premium",
    availability: "partial",
    note: "Les campagnes Premium, Pro et Business s'enregistrent sur cet appareil. Le suivi d'équipe reste en développement.",
  },
  {
    id: "calendar",
    href: "/studio/calendar",
    title: "Smart Marketing Calendar",
    menu: "Calendrier",
    summary: "Planifier campagnes, promotions, événements et publications.",
    minPlan: "pro",
    availability: "partial",
    note: "Le calendrier 30 jours s'affiche après génération. Sur Preview, le contenu est simulé et l'enregistrement bibliothèque dépend du client administratif serveur.",
  },
  {
    id: "intelligence",
    href: "/intelligence",
    title: "Marketing Intelligence",
    menu: "Intelligence",
    summary: "Créations, campagnes, planning et recommandations à partir de vos données.",
    minPlan: "free",
    availability: "operational",
    note: "Aucune performance commerciale n'est inventée. Seules vos données réelles s'affichent.",
  },
  {
    id: "business",
    href: "/business",
    title: "Business Center",
    menu: "Business Center",
    summary: "Espace Business prévu pour établissements, équipe et campagnes. Encore en développement.",
    minPlan: "business",
    availability: "partial",
    note: "Établissements, équipe et campagnes d'équipe sont en développement. Les API d'organisation exigent le client administratif serveur. La bibliothèque liste uniquement les créations du compte connecté.",
  },
];

/** Proposed commercial matrix — not applied to billing or SQL. */
export const PROPOSED_PLAN_POSITIONING: Record<
  PlanId,
  { title: string; intent: string; studios: StudioId[] }
> = {
  free: {
    title: "Découverte",
    intent: "Découvrir la plateforme, la bibliothèque et les studios verrouillés.",
    studios: ["social", "intelligence"],
  },
  premium: {
    title: "Création visuelle",
    intent: "Créer visuels, PLV et campagnes visuelles pour un commerce indépendant.",
    studios: ["design", "plv", "social", "campaigns", "intelligence"],
  },
  pro: {
    title: "Studio avancé",
    intent: "Piloter campagnes, calendrier et storyboards.",
    studios: ["design", "plv", "video", "social", "campaigns", "calendar", "intelligence"],
  },
  business: {
    title: "Pilotage multi-sites",
    intent: "Préparer établissements, équipe et campagnes partagées — encore en développement.",
    studios: [
      "design",
      "plv",
      "video",
      "social",
      "campaigns",
      "calendar",
      "intelligence",
      "business",
    ],
  },
};

export function getStudio(id: string) {
  return STUDIOS.find((studio) => studio.id === id);
}

export function studioUnlocked(plan: PlanId | null | undefined, studio: StudioDefinition, isAdmin = false) {
  if (isAdmin) return true;
  if (!plan) return false;
  return planAllows(plan, studio.minPlan);
}

export const PRIMARY_STUDIO_NAV = STUDIOS.filter((studio) => studio.id !== "intelligence");
