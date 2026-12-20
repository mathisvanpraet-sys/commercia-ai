import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  authorizeResolvedMembership,
  parseRequestedOrganizationId,
  resolveActiveMembership,
  type MembershipRecord,
} from "./active-membership.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

const orgA = "11111111-1111-4111-8111-111111111111";
const orgB = "22222222-2222-4222-8222-222222222222";
const orgC = "33333333-3333-4333-8333-333333333333";

function membership(
  organizationId: string,
  role: MembershipRecord["role"],
  extras: Partial<MembershipRecord> = {},
): MembershipRecord {
  return {
    organizationId,
    role,
    billingUserId: extras.billingUserId ?? "owner-" + organizationId.slice(0, 4),
    orgName: extras.orgName ?? "Org " + organizationId.slice(0, 4),
    accessible: extras.accessible ?? true,
    suspended: extras.suspended ?? false,
  };
}

test("single organization membership resolves without a browser id", () => {
  const resolved = resolveActiveMembership({
    memberships: [membership(orgA, "editor")],
  });
  assert.equal(resolved.ok, true);
  if (resolved.ok) {
    assert.equal(resolved.membership.organizationId, orgA);
    assert.equal(resolved.membership.role, "editor");
  }
});

test("multiple organizations require an explicit verified selection", () => {
  const memberships = [membership(orgA, "owner"), membership(orgB, "viewer")];
  const missing = resolveActiveMembership({ memberships });
  assert.equal(missing.ok, false);
  if (!missing.ok && !missing.none) {
    assert.equal(missing.status, 409);
    assert.equal(missing.code, "organization_selection_required");
    assert.equal(missing.organizations?.length, 2);
  }

  const selected = resolveActiveMembership({
    memberships,
    requestedOrganizationId: orgB,
    requestedOrganizationIdPresent: true,
  });
  assert.equal(selected.ok, true);
  if (selected.ok) {
    assert.equal(selected.membership.organizationId, orgB);
    assert.equal(selected.membership.role, "viewer");
  }
});

test("user without membership stays unresolved", () => {
  const resolved = resolveActiveMembership({ memberships: [] });
  assert.equal(resolved.ok, false);
  if (!resolved.ok) assert.equal(resolved.none, true);
});

test("browser organization id cannot open a foreign organization", () => {
  const resolved = resolveActiveMembership({
    memberships: [membership(orgA, "owner")],
    requestedOrganizationId: orgC,
    requestedOrganizationIdPresent: true,
  });
  assert.equal(resolved.ok, false);
  if (!resolved.ok && !resolved.none) {
    assert.equal(resolved.status, 403);
    assert.equal(resolved.code, "organization_forbidden");
  }
});

test("invalid browser organization id is rejected", () => {
  assert.equal(parseRequestedOrganizationId("not-an-org"), null);
  const resolved = resolveActiveMembership({
    memberships: [membership(orgA, "admin")],
    requestedOrganizationId: "forged",
    requestedOrganizationIdPresent: true,
  });
  assert.equal(resolved.ok, false);
  if (!resolved.ok && !resolved.none) {
    assert.equal(resolved.status, 403);
    assert.equal(resolved.code, "organization_id_invalid");
  }
});

test("suspended or inaccessible organizations fail closed", () => {
  const suspended = resolveActiveMembership({
    memberships: [membership(orgA, "admin", { suspended: true })],
  });
  assert.equal(suspended.ok, false);
  if (!suspended.ok && !suspended.none) {
    assert.equal(suspended.status, 410);
    assert.equal(suspended.code, "organization_suspended");
  }

  const inaccessible = resolveActiveMembership({
    memberships: [membership(orgA, "admin", { accessible: false })],
  });
  assert.equal(inaccessible.ok, false);
  if (!inaccessible.ok && !inaccessible.none) {
    assert.equal(inaccessible.status, 404);
    assert.equal(inaccessible.code, "organization_inaccessible");
  }
});

test("role checks use the active organization membership, not another org", () => {
  const memberships = [membership(orgA, "owner"), membership(orgB, "viewer")];
  const asViewer = resolveActiveMembership({
    memberships,
    requestedOrganizationId: orgB,
    requestedOrganizationIdPresent: true,
  });
  const write = authorizeResolvedMembership(asViewer, "campaigns.write");
  assert.equal(write.ok, false);
  if (!write.ok) assert.equal(write.status, 403);

  const asOwner = resolveActiveMembership({
    memberships,
    requestedOrganizationId: orgA,
    requestedOrganizationIdPresent: true,
  });
  assert.equal(authorizeResolvedMembership(asOwner, "org.billing").ok, true);
  assert.equal(authorizeResolvedMembership(asOwner, "members.manage").ok, true);
  assert.equal(authorizeResolvedMembership(asViewer, "org.read").ok, true);
  assert.equal(authorizeResolvedMembership(asViewer, "members.invite").ok, false);
});

test("owner admin editor viewer matrix stays bound to the resolved role", () => {
  const cases: Array<[MembershipRecord["role"], "org.billing" | "members.invite" | "campaigns.write" | "org.read", boolean]> = [
    ["owner", "org.billing", true],
    ["admin", "org.billing", false],
    ["admin", "members.invite", true],
    ["editor", "members.invite", false],
    ["editor", "campaigns.write", true],
    ["viewer", "campaigns.write", false],
    ["viewer", "org.read", true],
  ];
  for (const [role, action, allowed] of cases) {
    const resolved = resolveActiveMembership({ memberships: [membership(orgA, role)] });
    assert.equal(authorizeResolvedMembership(resolved, action).ok, allowed, `${role} ${action}`);
  }
});

test("membership lookup no longer picks an arbitrary organization with limit(1)", () => {
  const org = readFileSync(join(root, "lib/server/org.ts"), "utf8");
  const lookup = readFileSync(join(root, "lib/org/membership-lookup.ts"), "utf8");
  const account = readFileSync(join(root, "lib/supabase/account-record.ts"), "utf8");
  const route = readFileSync(join(root, "lib/server/org-route.ts"), "utf8");
  const callback = readFileSync(join(root, "app/api/shopify/callback/route.ts"), "utf8");
  assert.match(org, /resolveMembershipForUser/);
  assert.match(org, /listMembershipsForUser/);
  assert.match(lookup, /organization_membership_unreadable/);
  assert.match(lookup, /isMissingOrganizationMembersRelation/);
  assert.doesNotMatch(lookup, /from\("organization_members"\)[\s\S]{0,180}\.limit\(1\)/);
  assert.doesNotMatch(org, /from\("organization_members"\)[\s\S]{0,180}\.limit\(1\)/);
  assert.doesNotMatch(account, /from\("organization_members"\)[\s\S]{0,180}\.limit\(1\)/);
  assert.match(route, /resolveMembershipForUser/);
  assert.match(route, /readRequestedOrganizationId/);
  assert.match(callback, /listMembershipsForUser/);
  assert.match(callback, /verified\.organizationId/);
});

test("account overlay uses the resolved organization billing owner", () => {
  const account = readFileSync(join(root, "lib/supabase/account-record.ts"), "utf8");
  assert.match(account, /resolveMembershipForUser/);
  assert.match(account, /resolved\.membership\.billingUserId/);
  assert.match(account, /orgBillingBlock/);
  assert.match(account, /kind === "blocked"/);
  assert.doesNotMatch(account, /from\("organization_members"\)[\s\S]{0,180}\.limit\(1\)/);
});

test("browser organization selectors stay headers or cookies, then verified membership", () => {
  const helper = readFileSync(join(root, "lib/server/active-organization.ts"), "utf8");
  const members = readFileSync(join(root, "app/api/org/members/route.ts"), "utf8");
  const campaigns = readFileSync(join(root, "app/api/marketing/campaigns/[id]/route.ts"), "utf8");
  const establishments = readFileSync(join(root, "app/api/establishments/[id]/route.ts"), "utf8");
  assert.match(helper, /x-organization-id|ACTIVE_ORGANIZATION_HEADER/);
  assert.match(helper, /commercia-active-organization|ACTIVE_ORGANIZATION_COOKIE/);
  assert.doesNotMatch(members, /body\?\.organizationId|body\.organizationId/);
  assert.match(members, /ctx\.membership\.organizationId/);
  assert.doesNotMatch(campaigns, /body\?\.organizationId|body\.organizationId/);
  assert.match(campaigns, /eq\("organization_id", ctx\.membership\.organizationId\)/);
  assert.doesNotMatch(establishments, /body\?\.organizationId|body\.organizationId/);
  assert.match(establishments, /eq\("organization_id", ctx\.membership\.organizationId\)/);
});
