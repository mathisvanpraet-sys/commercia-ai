import {
  ACTIVE_ORGANIZATION_HEADER,
  parseRequestedOrganizationId,
  type PublicMembershipChoice,
} from "./active-membership.ts";

export const CONFIRMED_ORGANIZATION_KEY = "commercia-confirmed-organization";
export const ORGANIZATION_CHANGED_EVENT = "commercia-organization-changed";

export type OrgApiError = {
  status: number;
  error: string;
  code?: string;
  organizations?: PublicMembershipChoice[];
};

export function readConfirmedOrganizationId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return parseRequestedOrganizationId(window.sessionStorage.getItem(CONFIRMED_ORGANIZATION_KEY));
  } catch {
    return null;
  }
}

export function writeConfirmedOrganizationId(organizationId: string | null) {
  if (typeof window === "undefined") return;
  const previous = readConfirmedOrganizationId();
  let next: string | null = null;
  if (organizationId) {
    next = parseRequestedOrganizationId(organizationId);
  }
  if (previous === next) return;
  if (!next) {
    window.sessionStorage.removeItem(CONFIRMED_ORGANIZATION_KEY);
  } else {
    window.sessionStorage.setItem(CONFIRMED_ORGANIZATION_KEY, next);
  }
  window.dispatchEvent(new Event(ORGANIZATION_CHANGED_EVENT));
}

export function organizationRequestHeaders(init?: HeadersInit): Headers {
  const headers = new Headers(init);
  const confirmed = readConfirmedOrganizationId();
  if (confirmed && !headers.has(ACTIVE_ORGANIZATION_HEADER)) {
    headers.set(ACTIVE_ORGANIZATION_HEADER, confirmed);
  }
  return headers;
}

/** Browser fetch that transmits the last server-confirmed organization selector. */
export async function orgFetch(input: RequestInfo | URL, init?: RequestInit) {
  return fetch(input, {
    credentials: "same-origin",
    ...init,
    headers: organizationRequestHeaders(init?.headers),
  });
}

export function parseOrgApiError(status: number, data: unknown): OrgApiError {
  const payload = data && typeof data === "object" ? (data as Record<string, unknown>) : {};
  const error =
    typeof payload.error === "string" && payload.error.trim()
      ? payload.error
      : status === 409
        ? "Plusieurs organisations sont associées à ce compte. Sélectionnez l'organisation active."
        : status === 403
          ? "Cette organisation n'est pas accessible avec ce compte."
          : status === 404
            ? "Cette organisation est inaccessible."
            : status === 410
              ? "Cette organisation est suspendue."
              : "La demande organisation a échoué.";
  const organizations = Array.isArray(payload.organizations)
    ? payload.organizations.flatMap((row) => {
        if (!row || typeof row !== "object") return [];
        const item = row as Record<string, unknown>;
        const id = parseRequestedOrganizationId(item.id);
        const role = item.role;
        if (!id || (role !== "owner" && role !== "admin" && role !== "editor" && role !== "viewer")) {
          return [];
        }
        return [
          {
            id,
            name: typeof item.name === "string" ? item.name : "Organisation",
            role,
          } satisfies PublicMembershipChoice,
        ];
      })
    : undefined;
  return {
    status,
    error,
    code: typeof payload.code === "string" ? payload.code : undefined,
    organizations,
  };
}

export function isOrganizationSelectionError(error: OrgApiError) {
  return (
    error.status === 409 ||
    error.code === "organization_selection_required" ||
    error.status === 403 ||
    error.status === 404 ||
    error.status === 410
  );
}

export type MembershipsClientRow = PublicMembershipChoice & {
  usable?: boolean;
  suspended?: boolean;
  accessible?: boolean;
};

export type MembershipsClientState = {
  memberships: MembershipsClientRow[];
  activeOrganizationId: string | null;
  error: string;
  clearConfirmed: boolean;
};

function membershipRows(data: unknown): MembershipsClientRow[] {
  if (!data || typeof data !== "object") return [];
  const rows = (data as { memberships?: unknown }).memberships;
  if (!Array.isArray(rows)) return [];
  return rows.flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const item = row as Record<string, unknown>;
    const id = parseRequestedOrganizationId(item.id);
    const role = item.role;
    if (!id || (role !== "owner" && role !== "admin" && role !== "editor" && role !== "viewer")) {
      return [];
    }
    return [
      {
        id,
        name: typeof item.name === "string" ? item.name : "Organisation",
        role,
        usable: item.usable === true,
        suspended: item.suspended === true,
        accessible: item.accessible === true,
      } satisfies MembershipsClientRow,
    ];
  });
}

/** HTTP status is the source of truth; 409 still keeps the verified membership list. */
export function interpretMembershipsResponse(
  httpStatus: number,
  data: unknown,
): MembershipsClientState {
  const payload = data && typeof data === "object" ? (data as Record<string, unknown>) : {};
  const memberships = membershipRows(data);
  const parsed = parseOrgApiError(httpStatus, data);

  if (httpStatus === 200) {
    return {
      memberships,
      activeOrganizationId: parseRequestedOrganizationId(payload.activeOrganizationId),
      error: "",
      clearConfirmed: !parseRequestedOrganizationId(payload.activeOrganizationId),
    };
  }

  if (httpStatus === 409 || httpStatus === 403 || httpStatus === 404 || httpStatus === 410) {
    return {
      memberships,
      activeOrganizationId: null,
      error: parsed.error,
      clearConfirmed: true,
    };
  }

  return {
    memberships: [],
    activeOrganizationId: null,
    error: parsed.error,
    clearConfirmed: true,
  };
}
