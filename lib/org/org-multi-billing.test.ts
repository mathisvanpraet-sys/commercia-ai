import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { authorizeResolvedMembership, resolveActiveMembership, type MembershipRecord } from "./active-membership.ts";
import { parseOrgApiError } from "./org-api.ts";
import { resolveOrgBilling } from "./org-billing.ts";
import { canOrgRole } from "./permissions.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

const orgA = "11111111-1111-4111-8111-111111111111";
const orgB = "22222222-2222-4222-8222-222222222222";
const orgC = "33333333-3333-4333-8333-333333333333";
const userId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

function membership(
  organizationId: string,
  role: MembershipRecord["role"],
  extras: Partial<MembershipRecord> = {},
): MembershipRecord {
  return {
    organizationId,
    role,
    billingUserId: extras.billingUserId ?? `billing-${organizationId.slice(0, 4)}`,
    orgName: extras.orgName ?? `Org ${organizationId.slice(0, 4)}`,
    accessible: extras.accessible ?? true,
    suspended: extras.suspended ?? false,
  };
}

test("multi-org billing requires an explicit verified organization", () => {
  const memberships = [
    membership(orgA, "owner", { billingUserId: "owner-a" }),
    membership(orgB, "viewer", { billingUserId: "owner-b" }),
  ];
  const missing = resolveOrgBilling({ userId, memberships });
  assert.equal(missing.ok, false);
  if (!missing.ok) {
    assert.equal(missing.status, 409);
    assert.equal(missing.code, "organization_selection_required");
  }
});

test("switching organization changes billing pool, quotas owner and role", () => {
  const memberships = [
    membership(orgA, "owner", { billingUserId: "owner-a" }),
    membership(orgB, "editor", { billingUserId: "owner-b" }),
  ];
  const asA = resolveOrgBilling({
    userId,
    memberships,
    requestedOrganizationId: orgA,
    requestedOrganizationIdPresent: true,
  });
  const asB = resolveOrgBilling({
    userId,
    memberships,
    requestedOrganizationId: orgB,
    requestedOrganizationIdPresent: true,
  });
  assert.equal(asA.ok, true);
  assert.equal(asB.ok, true);
  if (asA.ok && asB.ok) {
    assert.equal(asA.organizationId, orgA);
    assert.equal(asA.billingUserId, "owner-a");
    assert.equal(asA.role, "owner");
    assert.equal(asB.organizationId, orgB);
    assert.equal(asB.billingUserId, "owner-b");
    assert.equal(asB.role, "editor");
    assert.notEqual(asA.billingUserId, asB.billingUserId);
  }
});

test("solo account keeps personal billing when no membership exists", () => {
  const resolved = resolveOrgBilling({ userId, memberships: [] });
  assert.equal(resolved.ok, true);
  if (resolved.ok) {
    assert.equal(resolved.organizationId, null);
    assert.equal(resolved.billingUserId, userId);
    assert.equal(resolved.role, null);
  }
});

test("foreign suspended and inaccessible organizations never become the billing pool", () => {
  const memberships = [membership(orgA, "admin", { billingUserId: "owner-a" })];
  const foreign = resolveOrgBilling({
    userId,
    memberships,
    requestedOrganizationId: orgC,
    requestedOrganizationIdPresent: true,
  });
  assert.equal(foreign.ok, false);
  if (!foreign.ok) assert.equal(foreign.status, 403);

  const suspended = resolveOrgBilling({
    userId,
    memberships: [membership(orgA, "admin", { suspended: true })],
  });
  assert.equal(suspended.ok, false);
  if (!suspended.ok) assert.equal(suspended.status, 410);

  const inaccessible = resolveOrgBilling({
    userId,
    memberships: [membership(orgA, "admin", { accessible: false })],
  });
  assert.equal(inaccessible.ok, false);
  if (!inaccessible.ok) assert.equal(inaccessible.status, 404);
});

test("permissions follow the organization selected after a switch", () => {
  const memberships = [membership(orgA, "owner"), membership(orgB, "viewer")];
  const asViewer = resolveActiveMembership({
    memberships,
    requestedOrganizationId: orgB,
    requestedOrganizationIdPresent: true,
  });
  assert.equal(authorizeResolvedMembership(asViewer, "campaigns.write").ok, false);
  assert.equal(authorizeResolvedMembership(asViewer, "members.invite").ok, false);
  assert.equal(canOrgRole("viewer", "org.read"), true);

  const asOwner = resolveActiveMembership({
    memberships,
    requestedOrganizationId: orgA,
    requestedOrganizationIdPresent: true,
  });
  assert.equal(authorizeResolvedMembership(asOwner, "org.billing").ok, true);
  assert.equal(authorizeResolvedMembership(asOwner, "members.manage").ok, true);
});

test("UI error parser keeps 409 403 404 and 410 distinct", () => {
  assert.equal(parseOrgApiError(409, { code: "organization_selection_required" }).status, 409);
  assert.match(parseOrgApiError(409, {}).error, /Sélectionnez/);
  assert.equal(parseOrgApiError(403, { code: "organization_forbidden" }).code, "organization_forbidden");
  assert.equal(parseOrgApiError(404, {}).status, 404);
  assert.equal(parseOrgApiError(410, {}).status, 410);
  const parsed = parseOrgApiError(409, {
    organizations: [{ id: orgA, name: "Alpha", role: "owner" }, { id: "forged", name: "X", role: "owner" }],
  });
  assert.equal(parsed.organizations?.length, 1);
  assert.equal(parsed.organizations?.[0]?.id, orgA);
});

test("Preview RPC attach sends only the server-resolved organization id", () => {
  const helper = readFileSync(join(root, "lib/server/record-generation-args.ts"), "utf8");
  assert.match(helper, /export function attachOrganizationRpcArg/);
  assert.match(helper, /rpcArgs\.p_organization_id = parsed/);
  assert.match(helper, /rpcArgs\.p_organization_id = null/);
  assert.match(helper, /parseRequestedOrganizationId/);
  assert.match(helper, /forcePreview/);
});

test("prepared SQL removes arbitrary org_billing_for_user selection", () => {
  const sql = readFileSync(join(root, "supabase/add-org-active-billing-v1.sql"), "utf8");
  const suspension = readFileSync(join(root, "supabase/add-org-suspension-v1.sql"), "utf8");
  assert.match(sql, /NEVER apply on Production/);
  assert.match(sql, /DO NOT APPLY without explicit human GO/);
  assert.match(sql, /p_organization_id uuid/);
  assert.match(sql, /organization selection required/);
  assert.match(sql, /organization forbidden/);
  assert.match(sql, /organization suspended/);
  assert.match(sql, /org_billing_for_user\(uid, p_organization_id\)/);
  assert.doesNotMatch(sql, /^\s*limit 1\s*;/im);
  assert.doesNotMatch(sql, /^\s*drop function /im);
  assert.match(sql, /membership_count > 1/);
  assert.match(suspension, /add column if not exists suspended_at/);
  assert.match(suspension, /Does NOT weaken RLS|Does NOT delete client data/);
  assert.doesNotMatch(suspension, /disable row level security/i);
});

test("multi-org quotas stay on the selected organization billing owner", () => {
  const memberships = [
    membership(orgA, "owner", { billingUserId: "owner-a" }),
    membership(orgB, "admin", { billingUserId: "owner-b" }),
  ];
  const unresolved = resolveOrgBilling({ userId, memberships });
  assert.equal(unresolved.ok, false);
  if (!unresolved.ok) assert.equal(unresolved.status, 409);

  const billedA = resolveOrgBilling({
    userId,
    memberships,
    requestedOrganizationId: orgA,
    requestedOrganizationIdPresent: true,
  });
  const billedB = resolveOrgBilling({
    userId,
    memberships,
    requestedOrganizationId: orgB,
    requestedOrganizationIdPresent: true,
  });
  assert.equal(billedA.ok && billedA.billingUserId === "owner-a", true);
  assert.equal(billedB.ok && billedB.billingUserId === "owner-b", true);
  assert.equal(billedA.ok && billedB.ok && billedA.billingUserId !== billedB.billingUserId, true);
});

test("switching from owner to viewer cannot keep previous organization permissions", () => {
  const memberships = [membership(orgA, "owner"), membership(orgB, "viewer")];
  const asOwner = authorizeResolvedMembership(
    resolveActiveMembership({
      memberships,
      requestedOrganizationId: orgA,
      requestedOrganizationIdPresent: true,
    }),
    "members.manage",
  );
  const asViewer = authorizeResolvedMembership(
    resolveActiveMembership({
      memberships,
      requestedOrganizationId: orgB,
      requestedOrganizationIdPresent: true,
    }),
    "members.manage",
  );
  assert.equal(asOwner.ok, true);
  assert.equal(asViewer.ok, false);
  if (!asViewer.ok) assert.equal(asViewer.status, 403);
});

test("interface transmits a verified organization and invitations stay single-org", () => {
  const switcher = readFileSync(join(root, "components/org/organization-switcher.tsx"), "utf8");
  const active = readFileSync(join(root, "app/api/org/active/route.ts"), "utf8");
  const memberships = readFileSync(join(root, "app/api/org/memberships/route.ts"), "utf8");
  const shell = readFileSync(join(root, "components/app-shell.tsx"), "utf8");
  const org = readFileSync(join(root, "lib/server/org.ts"), "utf8");
  const generate = readFileSync(join(root, "app/api/generate/route.ts"), "utf8");
  assert.match(shell, /OrganizationSwitcher/);
  assert.match(switcher, /\/api\/org\/memberships/);
  assert.match(switcher, /\/api\/org\/active/);
  assert.match(switcher, /usable\.some/);
  assert.match(switcher, /usable === true/);
  assert.match(active, /resolveActiveMembership/);
  assert.match(active, /listMembershipsForUser/);
  assert.match(memberships, /listMembershipsForUser/);
  assert.doesNotMatch(memberships, /body\?\.organizationId/);
  assert.match(org, /suspended_at/);
  assert.match(org, /Ce compte appartient déjà à une autre organisation/);
  assert.match(generate, /attachRecordRpcScope/);
  assert.match(generate, /orgGate\.organizationId/);
  assert.doesNotMatch(generate, /body\?\.organizationId|body\.organizationId/);
});
