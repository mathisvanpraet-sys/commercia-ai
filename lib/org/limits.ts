/**
 * Business organization limits — first freeze after cost/risk review.
 *
 * Rationale:
 * - Quotas IA restent ceux du plan Business (partagés via le compte facturé = owner).
 * - Établissements: 5 couvre un petit réseau (siège + 3–4 magasins) sans explosion Storage/UI.
 * - Membres: 10 (owner inclus) = équipe magasin typique; invitations abusives limitées.
 * - Évolutif: hausser ces constantes + éventuel add-on plus tard, sans nouveau Price ID aujourd'hui.
 */
export const BUSINESS_ORG_LIMITS = {
  maxEstablishments: 5,
  maxMembers: 10,
  invitationTtlDays: 7,
  maxCampaignsActive: 50,
} as const;

export type OrgRole = "owner" | "admin" | "editor" | "viewer";

export const ORG_ROLE_RANK: Record<OrgRole, number> = {
  viewer: 1,
  editor: 2,
  admin: 3,
  owner: 4,
};

export function orgRoleAtLeast(role: OrgRole, required: OrgRole) {
  return ORG_ROLE_RANK[role] >= ORG_ROLE_RANK[required];
}
