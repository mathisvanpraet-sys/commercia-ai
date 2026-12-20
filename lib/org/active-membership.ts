import type { OrgRole } from "./limits.ts";
import { assertOrgAction, type OrgAction } from "./permissions.ts";

export const ACTIVE_ORGANIZATION_HEADER = "x-organization-id";
export const ACTIVE_ORGANIZATION_COOKIE = "commercia-active-organization";

const ORGANIZATION_ID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type MembershipRecord = {
  organizationId: string;
  role: OrgRole;
  billingUserId: string;
  orgName: string;
  accessible: boolean;
  suspended: boolean;
};

export type PublicMembershipChoice = {
  id: string;
  name: string;
  role: OrgRole;
};

export type ActiveMembershipResolution =
  | { ok: true; membership: MembershipRecord; memberships: MembershipRecord[] }
  | {
      ok: false;
      none: true;
    }
  | {
      ok: false;
      none?: false;
      status: 403 | 404 | 409 | 410;
      code:
        | "organization_forbidden"
        | "organization_inaccessible"
        | "organization_suspended"
        | "organization_selection_required"
        | "organization_id_invalid";
      error: string;
      organizations?: PublicMembershipChoice[];
    };

export function isOrgRole(value: unknown): value is OrgRole {
  return value === "owner" || value === "admin" || value === "editor" || value === "viewer";
}

export function parseRequestedOrganizationId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const id = value.trim();
  if (!id) return null;
  return ORGANIZATION_ID_RE.test(id) ? id.toLowerCase() : null;
}

export function requestedOrganizationIdState(value: unknown): {
  present: boolean;
  id: string | null;
} {
  if (typeof value !== "string" || !value.trim()) return { present: false, id: null };
  return { present: true, id: parseRequestedOrganizationId(value) };
}

function isUsable(membership: MembershipRecord) {
  return membership.accessible && !membership.suspended && isOrgRole(membership.role);
}

function publicChoices(memberships: MembershipRecord[]): PublicMembershipChoice[] {
  return memberships.filter(isUsable).map((membership) => ({
    id: membership.organizationId,
    name: membership.orgName,
    role: membership.role,
  }));
}

/**
 * Resolve the active organization from verified memberships only.
 * A browser-supplied organization id is accepted only when it matches one of
 * those memberships. It never grants access by itself.
 */
export function resolveActiveMembership(input: {
  memberships: MembershipRecord[];
  requestedOrganizationId?: string | null;
  requestedOrganizationIdPresent?: boolean;
}): ActiveMembershipResolution {
  const memberships = input.memberships;
  const requestedPresent =
    input.requestedOrganizationIdPresent === true ||
    (typeof input.requestedOrganizationId === "string" && input.requestedOrganizationId.trim() !== "");
  const requested = parseRequestedOrganizationId(input.requestedOrganizationId ?? null);

  if (requestedPresent && !requested) {
    return {
      ok: false,
      status: 403,
      code: "organization_id_invalid",
      error: "Identifiant d'organisation invalide.",
    };
  }

  if (requested) {
    const match = memberships.find(
      (membership) => membership.organizationId.toLowerCase() === requested,
    );
    if (!match) {
      return {
        ok: false,
        status: 403,
        code: "organization_forbidden",
        error: "Cette organisation n'est pas accessible avec ce compte.",
      };
    }
    if (match.suspended) {
      return {
        ok: false,
        status: 410,
        code: "organization_suspended",
        error: "Cette organisation est suspendue.",
      };
    }
    if (!isUsable(match)) {
      return {
        ok: false,
        status: 404,
        code: "organization_inaccessible",
        error: "Cette organisation est inaccessible.",
      };
    }
    return { ok: true, membership: match, memberships };
  }

  if (memberships.length === 0) return { ok: false, none: true };

  const usable = memberships.filter(isUsable);
  if (usable.length === 1) {
    return { ok: true, membership: usable[0]!, memberships };
  }
  if (usable.length > 1) {
    return {
      ok: false,
      status: 409,
      code: "organization_selection_required",
      error: "Plusieurs organisations sont associées à ce compte. Sélectionnez l'organisation active.",
      organizations: publicChoices(memberships),
    };
  }
  if (memberships.some((membership) => membership.suspended)) {
    return {
      ok: false,
      status: 410,
      code: "organization_suspended",
      error: "Cette organisation est suspendue.",
    };
  }
  return {
    ok: false,
    status: 404,
    code: "organization_inaccessible",
    error: "Aucune organisation accessible n'est associée à ce compte.",
  };
}

/** HTTP status for GET /api/org/memberships after a verified listing. */
export function membershipsListHttpStatus(
  resolved: ActiveMembershipResolution,
): 200 | 403 | 404 | 409 | 410 {
  if (resolved.ok) return 200;
  if ("none" in resolved && resolved.none) return 200;
  return resolved.status;
}

export function authorizeResolvedMembership(
  resolution: ActiveMembershipResolution,
  action: OrgAction,
):
  | { ok: true; membership: MembershipRecord }
  | { ok: false; status: number; error: string; code?: string; organizations?: PublicMembershipChoice[] } {
  if (resolution.ok) {
    const gate = assertOrgAction(resolution.membership.role, action);
    if (!gate.ok) return { ok: false, status: 403, error: gate.error };
    return { ok: true, membership: resolution.membership };
  }
  if ("none" in resolution && resolution.none) {
    return { ok: false, status: 404, error: "Aucune organisation associée à ce compte." };
  }
  return {
    ok: false,
    status: resolution.status,
    error: resolution.error,
    code: resolution.code,
    organizations: resolution.organizations,
  };
}
