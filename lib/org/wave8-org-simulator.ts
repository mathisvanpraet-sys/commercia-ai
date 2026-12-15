/**
 * TEST-ONLY in-memory multi-org simulator for Wave 8 validation.
 *
 * - Never import from production API routes or client bundles.
 * - Mirrors app rules: shared quotas on billing_user_id, role matrix, isolation.
 * - Does not call OpenAI, Stripe, or Supabase.
 */

import { BUSINESS_ORG_LIMITS, type OrgRole } from "./limits.ts";
import { canOrgRole, type OrgAction } from "./permissions.ts";
import { concurrentDebits, debitOnce, type QuotaBucket } from "./shared-quota.ts";

export const ORG_SIMULATION_MARKER = "TEST_ONLY_ORG_SIMULATION_v1" as const;

export type SimMember = { userId: string; role: OrgRole; email: string };
export type SimEstablishment = {
  id: string;
  name: string;
  isPrimary: boolean;
  archivedAt: string | null;
};
export type SimCampaign = {
  id: string;
  establishmentId: string | null;
  name: string;
  status: "draft" | "active" | "archived";
};
export type SimInvitation = {
  id: string;
  email: string;
  role: Exclude<OrgRole, "owner">;
  expiresAt: number;
  acceptedAt: number | null;
  revokedAt: number | null;
  token: string;
};
export type SimOrg = {
  id: string;
  name: string;
  billingUserId: string;
  members: SimMember[];
  establishments: SimEstablishment[];
  campaigns: SimCampaign[];
  invitations: SimInvitation[];
  textQuota: QuotaBucket;
  imageQuota: QuotaBucket;
};

export type SimStore = {
  marker: typeof ORG_SIMULATION_MARKER;
  orgs: Map<string, SimOrg>;
  userOrg: Map<string, string>;
  seq: number;
};

export function createOrgSimulator(seed?: Partial<SimStore>): SimStore {
  return {
    marker: ORG_SIMULATION_MARKER,
    orgs: seed?.orgs ?? new Map(),
    userOrg: seed?.userOrg ?? new Map(),
    seq: seed?.seq ?? 1,
  };
}

function nextId(store: SimStore, prefix: string) {
  store.seq += 1;
  return `${prefix}_${store.seq}`;
}

export function createBusinessOrg(
  store: SimStore,
  input: {
    ownerId: string;
    ownerEmail: string;
    name: string;
    textLimit: number;
    imageLimit: number;
  },
): SimOrg {
  if (store.userOrg.has(input.ownerId)) {
    throw new Error("user_already_in_org");
  }
  const org: SimOrg = {
    id: nextId(store, "org"),
    name: input.name,
    billingUserId: input.ownerId,
    members: [{ userId: input.ownerId, role: "owner", email: input.ownerEmail }],
    establishments: [
      {
        id: nextId(store, "est"),
        name: "Principal",
        isPrimary: true,
        archivedAt: null,
      },
    ],
    campaigns: [],
    invitations: [],
    textQuota: { used: 0, limit: input.textLimit },
    imageQuota: { used: 0, limit: input.imageLimit },
  };
  store.orgs.set(org.id, org);
  store.userOrg.set(input.ownerId, org.id);
  return org;
}

export function membership(store: SimStore, userId: string): { org: SimOrg; member: SimMember } | null {
  const orgId = store.userOrg.get(userId);
  if (!orgId) return null;
  const org = store.orgs.get(orgId);
  if (!org) return null;
  const member = org.members.find((m) => m.userId === userId);
  if (!member) return null;
  return { org, member };
}

export function assertAction(store: SimStore, userId: string, action: OrgAction) {
  const m = membership(store, userId);
  if (!m) return { ok: false as const, error: "no_org" };
  if (!canOrgRole(m.member.role, action)) return { ok: false as const, error: "forbidden" };
  return { ok: true as const, org: m.org, role: m.member.role };
}

export function invite(
  store: SimStore,
  actorId: string,
  email: string,
  role: Exclude<OrgRole, "owner">,
  now = Date.now(),
) {
  const gate = assertAction(store, actorId, "members.invite");
  if (!gate.ok) return gate;
  if (role === "admin" && gate.role !== "owner") {
    return { ok: false as const, error: "owner_only_admin_invite" };
  }
  if (gate.org.members.length >= BUSINESS_ORG_LIMITS.maxMembers) {
    return { ok: false as const, error: "member_limit" };
  }
  const invitation: SimInvitation = {
    id: nextId(store, "inv"),
    email: email.toLowerCase(),
    role,
    expiresAt: now + BUSINESS_ORG_LIMITS.invitationTtlDays * 86400000,
    acceptedAt: null,
    revokedAt: null,
    token: `tok_${store.seq}_${Math.random().toString(36).slice(2)}`,
  };
  gate.org.invitations.push(invitation);
  return { ok: true as const, invitation };
}

export function acceptInvite(
  store: SimStore,
  token: string,
  userId: string,
  email: string,
  now = Date.now(),
) {
  if (store.userOrg.has(userId)) return { ok: false as const, error: "already_in_org" };
  for (const org of store.orgs.values()) {
    const inv = org.invitations.find((i) => i.token === token);
    if (!inv) continue;
    if (inv.email !== email.toLowerCase()) return { ok: false as const, error: "email_mismatch" };
    if (inv.revokedAt) return { ok: false as const, error: "revoked" };
    if (inv.acceptedAt) return { ok: false as const, error: "already_accepted" };
    if (inv.expiresAt <= now) return { ok: false as const, error: "expired" };
    if (org.members.length >= BUSINESS_ORG_LIMITS.maxMembers) {
      return { ok: false as const, error: "member_limit" };
    }
    inv.acceptedAt = now;
    org.members.push({ userId, role: inv.role, email: email.toLowerCase() });
    store.userOrg.set(userId, org.id);
    return { ok: true as const, orgId: org.id, role: inv.role };
  }
  return { ok: false as const, error: "not_found" };
}

export function refuseInvite(
  store: SimStore,
  token: string,
  email: string,
  now = Date.now(),
) {
  for (const org of store.orgs.values()) {
    const inv = org.invitations.find((i) => i.token === token);
    if (!inv) continue;
    if (inv.email !== email.toLowerCase()) return { ok: false as const, error: "email_mismatch" };
    if (inv.acceptedAt) return { ok: false as const, error: "already_accepted" };
    if (inv.expiresAt <= now) return { ok: false as const, error: "expired" };
    inv.revokedAt = now;
    return { ok: true as const, refused: true };
  }
  return { ok: false as const, error: "not_found" };
}

export function revokeInvite(store: SimStore, actorId: string, invitationId: string, now = Date.now()) {
  const gate = assertAction(store, actorId, "members.manage");
  if (!gate.ok) return gate;
  const inv = gate.org.invitations.find((i) => i.id === invitationId);
  if (!inv) return { ok: false as const, error: "not_found" };
  inv.revokedAt = now;
  return { ok: true as const };
}

/** Shared debit: always hits billing owner's quota; viewer blocked. */
export function simulateGeneration(
  store: SimStore,
  userId: string,
  kind: "text" | "image",
  outcome: "success" | "provider_fail",
) {
  const m = membership(store, userId);
  if (!m) return { ok: false as const, error: "no_org", debited: false };
  if (!canOrgRole(m.member.role, "content.generate")) {
    return { ok: false as const, error: "viewer_blocked", debited: false };
  }
  if (outcome === "provider_fail") {
    return { ok: false as const, error: "provider_fail", debited: false };
  }
  const bucket = kind === "text" ? m.org.textQuota : m.org.imageQuota;
  const debit = debitOnce(bucket, 1);
  if (!debit.ok) return { ok: false as const, error: "quota_exhausted", debited: false };
  return {
    ok: true as const,
    debited: true,
    billingUserId: m.org.billingUserId,
    used: debit.used,
    remaining: debit.remaining,
  };
}

export function listEstablishments(store: SimStore, actorId: string, orgId: string) {
  const m = membership(store, actorId);
  if (!m || m.org.id !== orgId) return { ok: false as const, error: "isolation" };
  return { ok: true as const, items: m.org.establishments.filter((e) => !e.archivedAt) };
}

export function listCampaigns(store: SimStore, actorId: string, orgId: string) {
  const m = membership(store, actorId);
  if (!m || m.org.id !== orgId) return { ok: false as const, error: "isolation" };
  return { ok: true as const, items: m.org.campaigns };
}

export function addEstablishment(store: SimStore, actorId: string, name: string) {
  const gate = assertAction(store, actorId, "establishments.write");
  if (!gate.ok) return gate;
  const active = gate.org.establishments.filter((e) => !e.archivedAt).length;
  if (active >= BUSINESS_ORG_LIMITS.maxEstablishments) {
    return { ok: false as const, error: "establishment_limit" };
  }
  const est: SimEstablishment = {
    id: nextId(store, "est"),
    name,
    isPrimary: false,
    archivedAt: null,
  };
  gate.org.establishments.push(est);
  return { ok: true as const, establishment: est };
}

export function setPrimary(store: SimStore, actorId: string, establishmentId: string) {
  const gate = assertAction(store, actorId, "establishments.write");
  if (!gate.ok) return gate;
  const target = gate.org.establishments.find((e) => e.id === establishmentId);
  if (!target || target.archivedAt) return { ok: false as const, error: "invalid_target" };
  for (const e of gate.org.establishments) e.isPrimary = e.id === establishmentId;
  return { ok: true as const };
}

export function archiveEstablishment(store: SimStore, actorId: string, establishmentId: string) {
  const gate = assertAction(store, actorId, "establishments.write");
  if (!gate.ok) return gate;
  const target = gate.org.establishments.find((e) => e.id === establishmentId);
  if (!target) return { ok: false as const, error: "not_found" };
  if (target.isPrimary) return { ok: false as const, error: "cannot_archive_primary" };
  target.archivedAt = new Date().toISOString();
  return { ok: true as const };
}

export function addCampaign(
  store: SimStore,
  actorId: string,
  name: string,
  establishmentId: string | null,
) {
  const gate = assertAction(store, actorId, "campaigns.write");
  if (!gate.ok) return gate;
  const active = gate.org.campaigns.filter((c) => c.status === "active").length;
  if (active >= BUSINESS_ORG_LIMITS.maxCampaignsActive) {
    return { ok: false as const, error: "campaign_limit" };
  }
  if (establishmentId) {
    const est = gate.org.establishments.find((e) => e.id === establishmentId && !e.archivedAt);
    if (!est) return { ok: false as const, error: "bad_establishment" };
  }
  const campaign: SimCampaign = {
    id: nextId(store, "camp"),
    establishmentId,
    name,
    status: "active",
  };
  gate.org.campaigns.push(campaign);
  return { ok: true as const, campaign };
}

export function changeMemberRole(
  store: SimStore,
  actorId: string,
  targetUserId: string,
  role: Exclude<OrgRole, "owner">,
) {
  const gate = assertAction(store, actorId, "members.manage");
  if (!gate.ok) return gate;
  if (targetUserId === gate.org.billingUserId) return { ok: false as const, error: "owner_immutable" };
  if (role === "admin" && gate.role !== "owner") return { ok: false as const, error: "owner_only" };
  const target = gate.org.members.find((m) => m.userId === targetUserId);
  if (!target) return { ok: false as const, error: "not_found" };
  if (target.role === "admin" && gate.role !== "owner") {
    return { ok: false as const, error: "owner_only_admin_change" };
  }
  if (role === ("owner" as string)) return { ok: false as const, error: "transfer_disabled" };
  target.role = role;
  return { ok: true as const };
}

export { concurrentDebits };
