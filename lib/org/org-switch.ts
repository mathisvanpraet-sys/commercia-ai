import { writeActiveEstablishment } from "./establishment-context.ts";
import { writeConfirmedOrganizationId } from "./org-api.ts";

export const ORG_SCOPED_STORAGE_KEYS = [
  "commercia_active_establishment",
  "commercia-confirmed-organization",
] as const;

/** Drop client caches that belong to the previous organization. */
export function clearOrganizationClientState() {
  writeActiveEstablishment(null);
  writeConfirmedOrganizationId(null);
}

export function establishmentBelongsToActiveOrganization(
  establishmentOrganizationId: string | null | undefined,
  activeOrganizationId: string | null | undefined,
) {
  if (!establishmentOrganizationId || !activeOrganizationId) return false;
  return establishmentOrganizationId.toLowerCase() === activeOrganizationId.toLowerCase();
}
