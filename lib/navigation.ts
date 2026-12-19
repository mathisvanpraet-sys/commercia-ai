import { listedTools, type Tool } from "@/lib/catalog";
import { STUDIOS } from "@/lib/studios";

export type NavCategoryId =
  | "primary"
  | "studios"
  | "content"
  | "visual"
  | "marketing"
  | "clients"
  | "commerce"
  | "account";

export type NavLink = {
  href: string;
  label: string;
  /** Hide unless plan ≥ this (Business-only destinations). */
  minPlan?: "free" | "premium" | "pro" | "business";
};

export type NavCategory = {
  id: NavCategoryId;
  label: string;
  /** Tool slugs in display order; only listed + known tools appear. */
  toolSlugs?: string[];
  links?: NavLink[];
};

/**
 * Sidebar information architecture.
 * Standalone text generators stay reachable from Social Studio, not as primary nav.
 * videos / shopify remain listed as unavailable destinations.
 */
export const NAV_CATEGORIES: NavCategory[] = [
  {
    id: "primary",
    label: "Espace",
    links: [
      { href: "/dashboard", label: "Tableau de bord" },
      { href: "/creations", label: "Bibliothèque" },
      { href: "/intelligence", label: "Intelligence" },
    ],
  },
  {
    id: "studios",
    label: "Studios",
    links: STUDIOS.filter((studio) => studio.id !== "intelligence").map((studio) => ({
      href: studio.href,
      label: studio.menu,
    })),
  },
  {
    id: "clients",
    label: "Relation client",
    toolSlugs: ["avis"],
  },
  {
    id: "commerce",
    label: "Indisponible",
    toolSlugs: ["videos", "shopify"],
  },
  {
    id: "account",
    label: "Compte",
    links: [
      { href: "/tarifs", label: "Mon abonnement" },
      { href: "/parametres", label: "Paramètres" },
      { href: "/aide", label: "Aide" },
      { href: "/retours", label: "Vos retours" },
      { href: "/parametres/equipe", label: "Équipe", minPlan: "business" },
      { href: "/etablissements", label: "Établissements", minPlan: "business" },
      { href: "/marketing", label: "Campagnes équipe (en développement)", minPlan: "business" },
    ],
  },
];

export function toolsForCategory(category: NavCategory): Tool[] {
  if (!category.toolSlugs?.length) return [];
  const listed = new Map(listedTools().map((tool) => [tool.slug, tool]));
  return category.toolSlugs
    .map((slug) => listed.get(slug))
    .filter((tool): tool is Tool => Boolean(tool));
}
