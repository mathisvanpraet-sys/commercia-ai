import type { OrgRole } from "./limits.ts";
import {
  parseRequestedOrganizationId,
  resolveActiveMembership,
  type MembershipRecord,
} from "./active-membership.ts";

export type OrgBillingResolution =
  | {
      ok: true;
      organizationId: string | null;
      billingUserId: string;
      role: OrgRole | null;
    }
  | {
      ok: false;
      status: 403 | 404 | 409 | 410;
      code:
        | "organization_forbidden"
        | "organization_inaccessible"
        | "organization_suspended"
        | "organization_selection_required"
        | "organization_id_invalid";
      error: string;
    };

/**
 * Pure billing-pool resolver. Mirrors the prepared SQL contract:
 * never pick an arbitrary organization when several memberships exist.
 */
export function resolveOrgBilling(input: {
  userId: string;
  memberships: MembershipRecord[];
  requestedOrganizationId?: string | null;
  requestedOrganizationIdPresent?: boolean;
}): OrgBillingResolution {
  const resolved = resolveActiveMembership({
    memberships: input.memberships,
    requestedOrganizationId: input.requestedOrganizationId,
    requestedOrganizationIdPresent: input.requestedOrganizationIdPresent,
  });

  if (resolved.ok) {
    return {
      ok: true,
      organizationId: resolved.membership.organizationId,
      billingUserId: resolved.membership.billingUserId || input.userId,
      role: resolved.membership.role,
    };
  }

  if ("none" in resolved && resolved.none) {
    return {
      ok: true,
      organizationId: null,
      billingUserId: input.userId,
      role: null,
    };
  }

  return {
    ok: false,
    status: resolved.status,
    code: resolved.code,
    error: resolved.error,
  };
}

export function requestedBillingOrganizationId(value: unknown): string | null {
  return parseRequestedOrganizationId(value);
}
