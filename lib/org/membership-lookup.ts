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
};

/**
 * True only when PostgREST/Postgres reports that organization_members is absent.
 * Permission, JWT, network, and column errors stay false so callers fail closed.
 */
export function isMissingOrganizationMembersRelation(error: QueryError | null | undefined): boolean {
  if (!error) return false;
  const code = (error.code ?? "").trim().toUpperCase();
  const message = (error.message ?? "").toLowerCase();

  if (
    code === "42501" ||
    code === "PGRST301" ||
    message.includes("permission denied") ||
    message.includes("row-level security") ||
    message.includes("jwt") ||
    message.includes("not authorized") ||
    message.includes("fetch failed") ||
    message.includes("network")
  ) {
    return false;
  }

  if (code === "42703") return false;

  if (code === "42P01" || code === "PGRST205") return true;

  if (!message.includes("organization_members")) return false;
  return (
    message.includes("does not exist") ||
    message.includes("could not find the table") ||
    message.includes("schema cache")
  );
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
