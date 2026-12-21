import type { SupabaseClient } from "@supabase/supabase-js";
import { isOrgRole, type MembershipRecord } from "./active-membership.ts";

export type MembershipLookupFailure = {
  ok: false;
  status: 503;
  code: "organization_membership_unreadable";
  error: string;
};

export type MembershipLookupSuccess = {
  ok: true;
  memberships: MembershipRecord[];
};

export const MEMBERSHIP_UNREADABLE: MembershipLookupFailure = {
  ok: false,
  status: 503,
  code: "organization_membership_unreadable",
  error: "Lecture des appartenances organisation impossible.",
};

type QueryError = {
  code?: string | null;
  message?: string | null;
  details?: string | null;
  hint?: string | null;
};

function queryErrorText(error: QueryError): string {
  return [error.message, error.details, error.hint]
    .filter((part): part is string => typeof part === "string" && part.trim().length > 0)
    .join(" ")
    .toLowerCase();
}

function isDeniedMembershipLookup(error: QueryError, text: string): boolean {
  const code = (error.code ?? "").trim().toUpperCase();
  return (
    code === "42501" ||
    code === "PGRST301" ||
    text.includes("permission denied") ||
    text.includes("row-level security") ||
    text.includes("jwt") ||
    text.includes("not authorized") ||
    text.includes("fetch failed") ||
    text.includes("network")
  );
}

function mentionsRelation(text: string, relation: string): boolean {
  return text.includes(relation.toLowerCase());
}

function looksLikeMissingRelation(code: string, text: string): boolean {
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    text.includes("does not exist") ||
    text.includes("could not find the table") ||
    text.includes("schema cache")
  );
}

/**
 * True only when PostgREST/Postgres reports that organization_members is absent.
 * Bare 42P01/PGRST205 codes, other tables, permission, JWT, network, and column
 * errors stay false so callers fail closed.
 */
export function isMissingOrganizationMembersRelation(error: QueryError | null | undefined): boolean {
  if (!error) return false;
  const code = (error.code ?? "").trim().toUpperCase();
  const text = queryErrorText(error);

  if (isDeniedMembershipLookup(error, text)) return false;
  if (code === "42703") return false;
  if (!mentionsRelation(text, "organization_members")) return false;
  return looksLikeMissingRelation(code, text);
}

/**
 * True only when PostgREST/Postgres reports that organizations is absent.
 * Used by account deletion so Wave A can proceed without org tables, while
 * real read errors stay fail-closed.
 */
export function isMissingOrganizationsRelation(error: QueryError | null | undefined): boolean {
  if (!error) return false;
  const code = (error.code ?? "").trim().toUpperCase();
  const text = queryErrorText(error);

  if (isDeniedMembershipLookup(error, text)) return false;
  if (code === "42703") return false;
  if (mentionsRelation(text, "organization_members")) return false;
  if (!mentionsRelation(text, "organizations")) return false;
  return looksLikeMissingRelation(code, text);
}

/** Load every membership for a user. Never collapse to an arbitrary first row. */
export async function listMembershipsForUser(
  admin: SupabaseClient,
  userId: string,
): Promise<MembershipLookupSuccess | MembershipLookupFailure> {
  const { data: memberships, error } = await admin
    .from("organization_members")
    .select("organization_id, role")
    .eq("user_id", userId);
  if (error) {
    // Production Wave A has no org tables yet: a solo account is not an org outage.
    if (isMissingOrganizationMembersRelation(error)) {
      return { ok: true, memberships: [] };
    }
    return MEMBERSHIP_UNREADABLE;
  }
  if (!memberships?.length) return { ok: true, memberships: [] };

  const organizationIds = [
    ...new Set(
      memberships
        .map((row) => (typeof row.organization_id === "string" ? row.organization_id : ""))
        .filter(Boolean),
    ),
  ];
  type OrgRow = {
    id: string;
    name: string;
    billing_user_id: string;
    suspended_at?: string | null;
  };
  let orgQuery = organizationIds.length
    ? await admin
        .from("organizations")
        .select("id, name, billing_user_id, suspended_at")
        .in("id", organizationIds)
    : { data: [] as OrgRow[], error: null };
  if (orgQuery.error) {
    const missingSuspension =
      orgQuery.error.code === "42703" ||
      orgQuery.error.message?.toLowerCase().includes("suspended_at");
    if (!missingSuspension) return MEMBERSHIP_UNREADABLE;
    orgQuery = await admin
      .from("organizations")
      .select("id, name, billing_user_id")
      .in("id", organizationIds);
    if (orgQuery.error) return MEMBERSHIP_UNREADABLE;
  }
  const orgById = new Map((orgQuery.data ?? []).map((org) => [String(org.id), org as OrgRow]));

  return {
    ok: true,
    memberships: memberships.flatMap((row) => {
      const organizationId = typeof row.organization_id === "string" ? row.organization_id : "";
      if (!organizationId) return [];
      const org = orgById.get(organizationId);
      const role = isOrgRole(row.role) ? row.role : "viewer";
      return [
        {
          organizationId,
          role,
          billingUserId: org?.billing_user_id ? String(org.billing_user_id) : "",
          orgName: org?.name ? String(org.name) : "",
          accessible: Boolean(org) && isOrgRole(row.role),
          // Missing org rows stay inaccessible. suspended_at is read when the Preview column exists.
          suspended: Boolean(org?.suspended_at),
        } satisfies MembershipRecord,
      ];
    }),
  };
}
