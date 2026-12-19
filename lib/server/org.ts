import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { PlanId } from "@/lib/billing/plan-access";
import { assertBusinessPlan } from "@/lib/org/business-plan";
import { BUSINESS_ORG_LIMITS, type OrgRole } from "@/lib/org/limits";
import { assertOrgAction, type OrgAction } from "@/lib/org/permissions";
import { createInvitationToken, hashInvitationToken, normalizeInviteEmail } from "@/lib/org/invite-token";
import { sanitizeOrgDisplayName } from "@/lib/org/org-name";
import {
  isOrgRole,
  resolveActiveMembership,
  type ActiveMembershipResolution,
  type MembershipRecord,
} from "@/lib/org/active-membership";
import { readRequestedOrganizationId } from "@/lib/server/active-organization";
import type { Establishment, OrgCampaign, Organization, OrganizationInvitation, OrganizationMember } from "@/lib/org/types";

type Membership = { organizationId: string; role: OrgRole; billingUserId: string; orgName: string };

export type MembershipLookupFailure = {
  ok: false;
  status: 503;
  code: "organization_membership_unreadable";
  error: string;
};

export type ResolvedMembershipForUser = ActiveMembershipResolution | MembershipLookupFailure;

const MEMBERSHIP_UNREADABLE: MembershipLookupFailure = {
  ok: false,
  status: 503,
  code: "organization_membership_unreadable",
  error: "Lecture des appartenances organisation impossible.",
};

function mapOrg(row: Record<string, unknown>): Organization {
  return {
    id: String(row.id),
    name: String(row.name),
    billingUserId: String(row.billing_user_id),
    createdAt: String(row.created_at),
  };
}

function mapEstablishment(row: Record<string, unknown>): Establishment {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    name: String(row.name),
    address: String(row.address ?? ""),
    postalCode: String(row.postal_code ?? ""),
    city: String(row.city ?? ""),
    phone: String(row.phone ?? ""),
    email: String(row.email ?? ""),
    logoUrl: String(row.logo_url ?? ""),
    brandPrimary: String(row.brand_primary ?? "#0f172a"),
    brandSecondary: String(row.brand_secondary ?? "#38bdf8"),
    description: String(row.description ?? ""),
    commercialInfo: String(row.commercial_info ?? ""),
    sector: String(row.sector ?? ""),
    isPrimary: Boolean(row.is_primary),
    archivedAt: row.archived_at ? String(row.archived_at) : null,
    createdAt: String(row.created_at),
  };
}

function mapCampaign(row: Record<string, unknown>): OrgCampaign {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    establishmentId: row.establishment_id ? String(row.establishment_id) : null,
    name: String(row.name),
    objective: String(row.objective ?? ""),
    description: String(row.description ?? ""),
    status: row.status as OrgCampaign["status"],
    startsOn: row.starts_on ? String(row.starts_on) : null,
    endsOn: row.ends_on ? String(row.ends_on) : null,
    createdBy: String(row.created_by),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function toMembership(record: MembershipRecord): Membership {
  return {
    organizationId: record.organizationId,
    role: record.role,
    billingUserId: record.billingUserId,
    orgName: record.orgName,
  };
}

/** Load every membership for a user. Never collapse to an arbitrary first row. */
export async function listMembershipsForUser(
  admin: SupabaseClient,
  userId: string,
): Promise<{ ok: true; memberships: MembershipRecord[] } | MembershipLookupFailure> {
  const { data: memberships, error } = await admin
    .from("organization_members")
    .select("organization_id, role")
    .eq("user_id", userId);
  if (error) return MEMBERSHIP_UNREADABLE;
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

  return { ok: true, memberships: memberships.flatMap((row) => {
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
  }) };
}

/**
 * Resolve the active organization from verified memberships.
 * A browser-supplied organization id is used only after membership is confirmed.
 */
export async function resolveMembershipForUser(
  admin: SupabaseClient,
  userId: string,
  requested?: { present: boolean; id: string | null },
): Promise<ResolvedMembershipForUser> {
  const listed = await listMembershipsForUser(admin, userId);
  if (!listed.ok) return listed;
  const requestedState = requested ?? (await readRequestedOrganizationId());
  return resolveActiveMembership({
    memberships: listed.memberships,
    requestedOrganizationId: requestedState.id,
    requestedOrganizationIdPresent: requestedState.present,
  });
}

/** Resolve membership for authenticated user — never trust client org id alone. */
export async function getMembershipForUser(
  admin: SupabaseClient,
  userId: string,
): Promise<Membership | null> {
  const resolved = await resolveMembershipForUser(admin, userId);
  return resolved.ok ? toMembership(resolved.membership) : null;
}

export async function requireOrgAction(
  admin: SupabaseClient,
  userId: string,
  action: OrgAction,
): Promise<
  | { ok: true; membership: Membership }
  | { ok: false; status: number; error: string; code?: string }
> {
  const resolved = await resolveMembershipForUser(admin, userId);
  if (!resolved.ok) {
    if ("none" in resolved && resolved.none) {
      return { ok: false, status: 404, error: "Aucune organisation associée à ce compte." };
    }
    return {
      ok: false,
      status: resolved.status,
      error: resolved.error,
      code: "code" in resolved ? resolved.code : undefined,
    };
  }
  const membership = toMembership(resolved.membership);
  const gate = assertOrgAction(membership.role, action);
  if (!gate.ok) return { ok: false, status: 403, error: gate.error };
  return { ok: true, membership };
}

export async function requireBusinessPlan(plan: PlanId) {
  return assertBusinessPlan(plan);
}

async function readOrganizationAccess(
  admin: SupabaseClient,
  organizationId: string,
): Promise<{ ok: true } | { ok: false; status: 404 | 410 | 503; error: string }> {
  let query = await admin
    .from("organizations")
    .select("id, suspended_at")
    .eq("id", organizationId)
    .maybeSingle();
  if (query.error) {
    const missingSuspension =
      query.error.code === "42703" ||
      query.error.message?.toLowerCase().includes("suspended_at");
    if (!missingSuspension) {
      return {
        ok: false,
        status: 503,
        error: "Lecture de l'organisation impossible.",
      };
    }
    query = await admin.from("organizations").select("id").eq("id", organizationId).maybeSingle();
    if (query.error) {
      return {
        ok: false,
        status: 503,
        error: "Lecture de l'organisation impossible.",
      };
    }
  }
  if (!query.data) {
    return { ok: false, status: 404, error: "Cette organisation est inaccessible." };
  }
  if ("suspended_at" in query.data && query.data.suspended_at) {
    return { ok: false, status: 410, error: "Cette organisation est suspendue." };
  }
  return { ok: true };
}

/**
 * Owner-only suspension write. Prepared for Preview after add-org-suspension-v1.sql.
 * Does not run unless a caller invokes it; this mission must not mutate remote data.
 */
export async function setOrganizationSuspended(
  admin: SupabaseClient,
  input: { organizationId: string; userId: string; suspended: boolean },
): Promise<
  | { ok: true; suspended: boolean }
  | { ok: false; status: number; error: string; code?: string }
> {
  const listed = await listMembershipsForUser(admin, input.userId);
  if (!listed.ok) return listed;
  const membership = listed.memberships.find(
    (row) => row.organizationId.toLowerCase() === input.organizationId.toLowerCase(),
  );
  if (!membership) {
    return {
      ok: false,
      status: 403,
      error: "Cette organisation n'est pas accessible avec ce compte.",
      code: "organization_forbidden",
    };
  }
  if (membership.role !== "owner") {
    return { ok: false, status: 403, error: "Seul le propriétaire peut suspendre l'organisation." };
  }

  const rpc = await admin.rpc("org_set_suspended", {
    p_organization_id: membership.organizationId,
    p_suspended: input.suspended,
  });
  if (!rpc.error) return { ok: true, suspended: input.suspended };

  const missingFn =
    rpc.error.code === "PGRST202" ||
    rpc.error.message?.toLowerCase().includes("could not find the function");
  if (!missingFn) {
    const missingSuspension =
      rpc.error.code === "42703" || rpc.error.message?.toLowerCase().includes("suspended_at");
    return {
      ok: false,
      status: missingSuspension ? 503 : 500,
      error: missingSuspension
        ? "La suspension d'organisation n'est pas encore disponible sur la base."
        : "Impossible de modifier la suspension de l'organisation.",
    };
  }

  const { error } = await admin
    .from("organizations")
    .update({ suspended_at: input.suspended ? new Date().toISOString() : null })
    .eq("id", membership.organizationId);
  if (error) {
    const missingSuspension =
      error.code === "42703" || error.message?.toLowerCase().includes("suspended_at");
    return {
      ok: false,
      status: missingSuspension ? 503 : 500,
      error: missingSuspension
        ? "La suspension d'organisation n'est pas encore disponible sur la base."
        : "Impossible de modifier la suspension de l'organisation.",
    };
  }
  return { ok: true, suspended: input.suspended };
}

async function findOrgByBillingUser(admin: SupabaseClient, userId: string) {
  const { data } = await admin
    .from("organizations")
    .select("id, name, billing_user_id, created_at")
    .eq("billing_user_id", userId)
    .maybeSingle();
  return data ?? null;
}

async function ensureOwnerMembership(
  admin: SupabaseClient,
  organizationId: string,
  userId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data: existing } = await admin
    .from("organization_members")
    .select("user_id, role")
    .eq("organization_id", organizationId)
    .eq("user_id", userId)
    .maybeSingle();
  if (existing) return { ok: true };

  const { error } = await admin.from("organization_members").insert({
    organization_id: organizationId,
    user_id: userId,
    role: "owner",
  });
  if (error) {
    // Race: another request inserted the row
    const { data: again } = await admin
      .from("organization_members")
      .select("user_id")
      .eq("organization_id", organizationId)
      .eq("user_id", userId)
      .maybeSingle();
    if (again) return { ok: true };
    return { ok: false, error: "Impossible d'enregistrer le propriétaire." };
  }
  return { ok: true };
}

async function ensurePrimaryEstablishment(
  admin: SupabaseClient,
  organizationId: string,
  primaryName: string,
): Promise<{ ok: true; establishmentId: string } | { ok: false; error: string }> {
  const { data: primary } = await admin
    .from("establishments")
    .select("id")
    .eq("organization_id", organizationId)
    .eq("is_primary", true)
    .is("archived_at", null)
    .maybeSingle();
  if (primary?.id) return { ok: true, establishmentId: primary.id };

  // Any active establishment → promote as primary (avoids unique-index conflict)
  const { data: anyActive } = await admin
    .from("establishments")
    .select("id")
    .eq("organization_id", organizationId)
    .is("archived_at", null)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (anyActive?.id) {
    await admin
      .from("establishments")
      .update({ is_primary: false })
      .eq("organization_id", organizationId)
      .eq("is_primary", true);
    const { error: promoteError } = await admin
      .from("establishments")
      .update({ is_primary: true })
      .eq("id", anyActive.id)
      .eq("organization_id", organizationId);
    if (!promoteError) return { ok: true, establishmentId: anyActive.id };
  }

  const { data: created, error: estError } = await admin
    .from("establishments")
    .insert({
      organization_id: organizationId,
      name: primaryName,
      is_primary: true,
    })
    .select("id")
    .single();
  if (estError || !created) {
    // Unique primary race: re-read
    const { data: raced } = await admin
      .from("establishments")
      .select("id")
      .eq("organization_id", organizationId)
      .eq("is_primary", true)
      .is("archived_at", null)
      .maybeSingle();
    if (raced?.id) return { ok: true, establishmentId: raced.id };
    return { ok: false, error: "Impossible de créer l'établissement principal." };
  }
  return { ok: true, establishmentId: created.id };
}

async function attachLegacyCreations(
  admin: SupabaseClient,
  userId: string,
  organizationId: string,
  establishmentId: string,
) {
  await admin
    .from("creations")
    .update({
      organization_id: organizationId,
      establishment_id: establishmentId,
    })
    .eq("user_id", userId)
    .is("organization_id", null);
}

/**
 * Ensure a Business billing user has an organization + primary establishment.
 * Idempotent and self-healing:
 * - Org exists + membership → OK
 * - Org exists without membership (orphan after unique billing_user_id) → attach owner + primary
 * - Race on insert → recover by billing_user_id
 */
export async function ensureBusinessOrganization(
  admin: SupabaseClient,
  input: { userId: string; plan: PlanId; displayName: string; shopName: string },
): Promise<
  | { ok: true; membership: Membership }
  | {
      ok: false;
      status: number;
      error: string;
      code?: "business_plan_required" | "org_service_role_grant_missing" | "org_table_missing";
      diag?: { pgCode: string; missingGrant: boolean; missingTable: boolean; fixSql: string | null };
    }
> {
  const planGate = await requireBusinessPlan(input.plan);
  if (!planGate.ok) return planGate;

  const listed = await listMembershipsForUser(admin, input.userId);
  if (!listed.ok) return { ok: false, status: listed.status, error: listed.error };
  if (listed.memberships.length > 0) {
    const resolved = await resolveMembershipForUser(admin, input.userId);
    if (resolved.ok) return { ok: true, membership: toMembership(resolved.membership) };
    if (!("none" in resolved && resolved.none)) {
      return { ok: false, status: resolved.status, error: resolved.error };
    }
  }

  const orgName = sanitizeOrgDisplayName(input.shopName, input.displayName, "Mon organisation");
  const primaryName = sanitizeOrgDisplayName(input.shopName, orgName, "Établissement principal");

  // Heal orphan org (unique billing_user_id already taken, membership missing)
  const preexisting = await findOrgByBillingUser(admin, input.userId);
  if (preexisting) {
    const member = await ensureOwnerMembership(admin, preexisting.id, input.userId);
    if (!member.ok) return { ok: false, status: 500, error: member.error };
    const est = await ensurePrimaryEstablishment(admin, preexisting.id, primaryName);
    if (!est.ok) return { ok: false, status: 500, error: est.error };
    await attachLegacyCreations(admin, input.userId, preexisting.id, est.establishmentId);
    const healed = await resolveMembershipForUser(admin, input.userId);
    if (healed.ok) return { ok: true, membership: toMembership(healed.membership) };
    return {
      ok: true,
      membership: {
        organizationId: preexisting.id,
        role: "owner",
        billingUserId: input.userId,
        orgName: String(preexisting.name),
      },
    };
  }

  const { data: org, error: orgError } = await admin
    .from("organizations")
    .insert({ name: orgName, billing_user_id: input.userId })
    .select("id, name, billing_user_id, created_at")
    .single();

  if (orgError || !org) {
    // Unique race or transient error — heal via billing_user_id
    const raced = await findOrgByBillingUser(admin, input.userId);
    if (raced) {
      const member = await ensureOwnerMembership(admin, raced.id, input.userId);
      if (!member.ok) return { ok: false, status: 500, error: member.error };
      const est = await ensurePrimaryEstablishment(admin, raced.id, primaryName);
      if (!est.ok) return { ok: false, status: 500, error: est.error };
      await attachLegacyCreations(admin, input.userId, raced.id, est.establishmentId);
      const again = await resolveMembershipForUser(admin, input.userId);
      if (again.ok) return { ok: true, membership: toMembership(again.membership) };
      return {
        ok: true,
        membership: {
          organizationId: raced.id,
          role: "owner",
          billingUserId: input.userId,
          orgName: String(raced.name),
        },
      };
    }
    const pgCode = orgError?.code ?? "unknown";
    const pgMsg = (orgError?.message ?? "").toLowerCase();
    const missingGrant =
      pgCode === "42501" ||
      pgMsg.includes("permission denied") ||
      pgMsg.includes("row-level security");
    const missingTable =
      pgCode === "42P01" ||
      pgCode === "PGRST205" ||
      pgMsg.includes("does not exist") ||
      pgMsg.includes("schema cache");
    console.error(
      JSON.stringify({
        scope: "org.bootstrap",
        event: "create_failed",
        code: pgCode,
        missingGrant,
        missingTable,
        // Never log userId / shop names / full message (may contain identifiers)
      }),
    );
    return {
      ok: false,
      status: 500,
      error: missingGrant
        ? "Impossible de créer l'organisation : droits service_role manquants sur Preview. Appliquez supabase/fix-org-service-role-grants-v1.sql."
        : missingTable
          ? "Impossible de créer l'organisation : table organisations absente. Appliquez add-organizations-v1.sql sur Preview."
          : "Impossible de créer l'organisation. Vérifiez les migrations organisations sur Preview et le client administratif.",
      code: missingGrant
        ? ("org_service_role_grant_missing" as const)
        : missingTable
          ? ("org_table_missing" as const)
          : undefined,
      diag: {
        pgCode,
        missingGrant,
        missingTable,
        fixSql: missingGrant
          ? "supabase/fix-org-service-role-grants-v1.sql"
          : missingTable
            ? "supabase/add-organizations-v1.sql"
            : null,
      },
    };
  }

  const member = await ensureOwnerMembership(admin, org.id, input.userId);
  if (!member.ok) return { ok: false, status: 500, error: member.error };

  const est = await ensurePrimaryEstablishment(admin, org.id, primaryName);
  if (!est.ok) return { ok: false, status: 500, error: est.error };

  await attachLegacyCreations(admin, input.userId, org.id, est.establishmentId);

  return {
    ok: true,
    membership: {
      organizationId: org.id,
      role: "owner",
      billingUserId: input.userId,
      orgName: org.name,
    },
  };
}

export async function listMembers(admin: SupabaseClient, organizationId: string) {
  const { data, error } = await admin
    .from("organization_members")
    .select("organization_id, user_id, role, joined_at")
    .eq("organization_id", organizationId)
    .order("joined_at", { ascending: true });
  if (error) return { ok: false as const, error: error.message };
  const members: OrganizationMember[] = [];
  for (const row of data ?? []) {
    const { data: profile } = await admin
      .from("profiles")
      .select("name")
      .eq("id", row.user_id)
      .maybeSingle();
    let email: string | undefined;
    try {
      const { data: authUser } = await admin.auth.admin.getUserById(row.user_id);
      email = authUser.user?.email;
    } catch {
      email = undefined;
    }
    members.push({
      organizationId: row.organization_id,
      userId: row.user_id,
      role: row.role as OrgRole,
      joinedAt: row.joined_at,
      name: profile?.name,
      email,
    });
  }
  return { ok: true as const, members };
}

export async function createInvitation(
  admin: SupabaseClient,
  input: {
    organizationId: string;
    email: string;
    role: Exclude<OrgRole, "owner">;
    invitedBy: string;
  },
) {
  const email = normalizeInviteEmail(input.email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false as const, status: 400, error: "Adresse e-mail invalide." };
  }

  const { count: memberCount } = await admin
    .from("organization_members")
    .select("*", { count: "exact", head: true })
    .eq("organization_id", input.organizationId);
  const { count: openInvites } = await admin
    .from("organization_invitations")
    .select("*", { count: "exact", head: true })
    .eq("organization_id", input.organizationId)
    .is("accepted_at", null)
    .is("revoked_at", null);
  const occupied = (memberCount ?? 0) + (openInvites ?? 0);
  if (occupied >= BUSINESS_ORG_LIMITS.maxMembers) {
    return {
      ok: false as const,
      status: 403,
      error: `Limite de ${BUSINESS_ORG_LIMITS.maxMembers} membres (invitations ouvertes comprises) atteinte.`,
    };
  }

  const { raw, hash } = createInvitationToken();
  const expires = new Date();
  expires.setUTCDate(expires.getUTCDate() + BUSINESS_ORG_LIMITS.invitationTtlDays);

  const { data, error } = await admin
    .from("organization_invitations")
    .insert({
      organization_id: input.organizationId,
      email,
      role: input.role,
      token_hash: hash,
      expires_at: expires.toISOString(),
      invited_by: input.invitedBy,
    })
    .select(
      "id, organization_id, email, role, expires_at, invited_by, created_at, accepted_at, revoked_at",
    )
    .single();
  if (error || !data) {
    return {
      ok: false as const,
      status: 400,
      error: "Invitation impossible (e-mail déjà invité ou conflit).",
    };
  }

  const invitation: OrganizationInvitation = {
    id: data.id,
    organizationId: data.organization_id,
    email: data.email,
    role: data.role,
    expiresAt: data.expires_at,
    invitedBy: data.invited_by,
    createdAt: data.created_at,
    acceptedAt: data.accepted_at,
    revokedAt: data.revoked_at,
    acceptToken: raw,
  };
  return { ok: true as const, invitation };
}

export async function acceptInvitation(
  admin: SupabaseClient,
  input: { rawToken: string; userId: string; userEmail: string },
) {
  const hash = hashInvitationToken(input.rawToken.trim());
  const { data: invite, error } = await admin
    .from("organization_invitations")
    .select("*")
    .eq("token_hash", hash)
    .maybeSingle();
  if (error || !invite) {
    return { ok: false as const, status: 404, error: "Invitation introuvable ou invalide." };
  }
  if (invite.revoked_at) {
    return { ok: false as const, status: 410, error: "Cette invitation a été révoquée." };
  }
  if (invite.accepted_at) {
    return { ok: false as const, status: 409, error: "Cette invitation a déjà été utilisée." };
  }
  if (new Date(invite.expires_at).getTime() <= Date.now()) {
    return { ok: false as const, status: 410, error: "Cette invitation a expiré." };
  }
  if (normalizeInviteEmail(invite.email) !== normalizeInviteEmail(input.userEmail)) {
    return {
      ok: false as const,
      status: 403,
      error: "Connectez-vous avec l'adresse e-mail invitée.",
    };
  }

  const targetOrg = await readOrganizationAccess(admin, String(invite.organization_id));
  if (!targetOrg.ok) return targetOrg;

  const listed = await listMembershipsForUser(admin, input.userId);
  if (!listed.ok) {
    return { ok: false as const, status: listed.status, error: listed.error };
  }
  const existingMemberships = listed.memberships;
  if (existingMemberships.some((membership) => membership.organizationId !== invite.organization_id)) {
    return {
      ok: false as const,
      status: 409,
      error: "Ce compte appartient déjà à une autre organisation.",
    };
  }
  if (existingMemberships.some((membership) => membership.organizationId === invite.organization_id)) {
    await admin
      .from("organization_invitations")
      .update({ accepted_at: new Date().toISOString() })
      .eq("id", invite.id);
    return { ok: true as const, organizationId: invite.organization_id as string };
  }

  const { count: memberCount } = await admin
    .from("organization_members")
    .select("*", { count: "exact", head: true })
    .eq("organization_id", invite.organization_id);
  if ((memberCount ?? 0) >= BUSINESS_ORG_LIMITS.maxMembers) {
    return { ok: false as const, status: 403, error: "L'organisation a atteint sa limite de membres." };
  }

  const { error: joinError } = await admin.from("organization_members").insert({
    organization_id: invite.organization_id,
    user_id: input.userId,
    role: invite.role,
  });
  if (joinError) {
    return { ok: false as const, status: 500, error: "Impossible de rejoindre l'organisation." };
  }
  await admin
    .from("organization_invitations")
    .update({ accepted_at: new Date().toISOString() })
    .eq("id", invite.id);

  return { ok: true as const, organizationId: invite.organization_id as string };
}

export async function listEstablishments(admin: SupabaseClient, organizationId: string, includeArchived = false) {
  let query = admin
    .from("establishments")
    .select("*")
    .eq("organization_id", organizationId)
    .order("is_primary", { ascending: false })
    .order("created_at", { ascending: true });
  if (!includeArchived) query = query.is("archived_at", null);
  const { data, error } = await query;
  if (error) return { ok: false as const, error: error.message };
  return { ok: true as const, establishments: (data ?? []).map((row) => mapEstablishment(row)) };
}

export async function createEstablishment(
  admin: SupabaseClient,
  organizationId: string,
  fields: Partial<Establishment> & { name: string },
) {
  const { count } = await admin
    .from("establishments")
    .select("*", { count: "exact", head: true })
    .eq("organization_id", organizationId)
    .is("archived_at", null);
  if ((count ?? 0) >= BUSINESS_ORG_LIMITS.maxEstablishments) {
    return {
      ok: false as const,
      status: 403,
      error: `Limite de ${BUSINESS_ORG_LIMITS.maxEstablishments} établissements atteinte.`,
    };
  }
  const name = fields.name.trim().slice(0, 120);
  if (name.length < 2) {
    return { ok: false as const, status: 400, error: "Indiquez un nom d'établissement." };
  }
  const { data, error } = await admin
    .from("establishments")
    .insert({
      organization_id: organizationId,
      name,
      address: (fields.address ?? "").slice(0, 200),
      postal_code: (fields.postalCode ?? "").slice(0, 20),
      city: (fields.city ?? "").slice(0, 80),
      phone: (fields.phone ?? "").slice(0, 40),
      email: (fields.email ?? "").slice(0, 120),
      logo_url: (fields.logoUrl ?? "").slice(0, 500),
      brand_primary: fields.brandPrimary || "#0f172a",
      brand_secondary: fields.brandSecondary || "#38bdf8",
      description: (fields.description ?? "").slice(0, 2000),
      commercial_info: (fields.commercialInfo ?? "").slice(0, 2000),
      sector: (fields.sector ?? "").slice(0, 120),
      is_primary: false,
    })
    .select("*")
    .single();
  if (error || !data) {
    return { ok: false as const, status: 500, error: "Création d'établissement impossible." };
  }
  return { ok: true as const, establishment: mapEstablishment(data) };
}

export async function listCampaigns(admin: SupabaseClient, organizationId: string) {
  const { data, error } = await admin
    .from("org_campaigns")
    .select("*")
    .eq("organization_id", organizationId)
    .order("updated_at", { ascending: false });
  if (error) return { ok: false as const, error: error.message };
  return { ok: true as const, campaigns: (data ?? []).map((row) => mapCampaign(row)) };
}

export async function createCampaign(
  admin: SupabaseClient,
  input: {
    organizationId: string;
    userId: string;
    name: string;
    objective?: string;
    description?: string;
    establishmentId?: string | null;
    startsOn?: string | null;
    endsOn?: string | null;
    status?: OrgCampaign["status"];
  },
) {
  const name = input.name.trim().slice(0, 160);
  if (name.length < 2) {
    return { ok: false as const, status: 400, error: "Indiquez un nom de campagne." };
  }
  if (input.establishmentId) {
    const { data: est } = await admin
      .from("establishments")
      .select("id")
      .eq("id", input.establishmentId)
      .eq("organization_id", input.organizationId)
      .is("archived_at", null)
      .maybeSingle();
    if (!est) {
      return { ok: false as const, status: 400, error: "Établissement invalide pour cette organisation." };
    }
  }
  const { count } = await admin
    .from("org_campaigns")
    .select("*", { count: "exact", head: true })
    .eq("organization_id", input.organizationId)
    .neq("status", "archived");
  if ((count ?? 0) >= BUSINESS_ORG_LIMITS.maxCampaignsActive) {
    return {
      ok: false as const,
      status: 403,
      error: `Limite de ${BUSINESS_ORG_LIMITS.maxCampaignsActive} campagnes actives atteinte.`,
    };
  }
  const { data, error } = await admin
    .from("org_campaigns")
    .insert({
      organization_id: input.organizationId,
      establishment_id: input.establishmentId || null,
      name,
      objective: (input.objective ?? "").slice(0, 500),
      description: (input.description ?? "").slice(0, 4000),
      status: input.status ?? "draft",
      starts_on: input.startsOn || null,
      ends_on: input.endsOn || null,
      created_by: input.userId,
    })
    .select("*")
    .single();
  if (error || !data) {
    return { ok: false as const, status: 500, error: "Création de campagne impossible." };
  }
  return { ok: true as const, campaign: mapCampaign(data) };
}

export { mapOrg, mapEstablishment, mapCampaign };
