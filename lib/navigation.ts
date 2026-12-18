import { listedTools, type Tool } from "@/lib/catalog";

export type NavCategoryId =
  | "primary"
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

/** Sidebar information architecture — only real destinations. */
export const NAV_CATEGORIES: NavCategory[] = [
  {
    id: "primary",
    label: "Espace",
    links: [
      { href: "/dashboard", label: "Tableau de bord" },
      { href: "/creations", label: "Mes créations" },
      { href: "/etablissements", label: "Établissements", minPlan: "business" },
    ],
  },
  {
    id: "content",
    label: "Création de contenu",
    toolSlugs: ["instagram", "facebook", "publications", "descriptions", "promotions", "tiktok"],
  },
  {
    id: "visual",
    label: "Création visuelle",
    toolSlugs: ["visuels", "plv"],
  },
  {
    id: "marketing",
    label: "Gestion marketing",
    toolSlugs: ["calendrier", "assistant"],
    links: [{ href: "/marketing", label: "Campagnes & stratégie", minPlan: "business" }],
  },
  {
    id: "clients",
    label: "Relation client",
    toolSlugs: ["avis"],
  },
  {
    id: "commerce",
    label: "Gestion du commerce",
    toolSlugs: ["videos", "shopify"],
  },
  {
    id: "account",
    label: "Gestion personnelle",
    links: [
      { href: "/tarifs", label: "Mon abonnement" },
      { href: "/parametres", label: "Paramètres" },
      { href: "/aide", label: "Aide" },
      { href: "/retours", label: "Vos retours" },
      { href: "/parametres/equipe", label: "Équipe", minPlan: "business" },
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
