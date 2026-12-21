import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { resolveOrgBilling } from "./org-billing.ts";
import { canOrgRole } from "./permissions.ts";
import type { MembershipRecord } from "./active-membership.ts";
import { attachRecordRpcScope } from "../server/record-generation-args.ts";
import { classifyRecordRpcError } from "../server/record-rpc-error.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

function read(rel: string) {
  return readFileSync(join(root, rel), "utf8");
}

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

test("personal users keep personal billing and never receive an organization id", () => {
  const resolved = resolveOrgBilling({ userId, memberships: [] });
  assert.equal(resolved.ok, true);
  if (resolved.ok) {
    assert.equal(resolved.organizationId, null);
    assert.equal(resolved.billingUserId, userId);
  }
  const args: Record<string, unknown> = {};
  attachRecordRpcScope(args, { establishmentId: null, organizationId: resolved.ok ? resolved.organizationId : "x" }, {
    forceEnabled: true,
    forcePreview: true,
  });
  assert.equal(args.p_organization_id, null);
});

test("single organization bills that organization pool", () => {
  const resolved = resolveOrgBilling({
    userId,
    memberships: [membership(orgA, "editor", { billingUserId: "owner-a" })],
  });
  assert.equal(resolved.ok, true);
  if (resolved.ok) {
    assert.equal(resolved.organizationId, orgA);
    assert.equal(resolved.billingUserId, "owner-a");
    assert.equal(resolved.role, "editor");
  }
});

test("multiple organizations require selection and never fall back to personal quota", () => {
  const memberships = [membership(orgA, "owner"), membership(orgB, "admin")];
  const missing = resolveOrgBilling({ userId, memberships });
  assert.equal(missing.ok, false);
  if (!missing.ok) {
    assert.equal(missing.status, 409);
    assert.equal(missing.code, "organization_selection_required");
  }
});

test("viewer cannot generate and foreign or suspended organizations stay refused", () => {
  assert.equal(canOrgRole("viewer", "content.generate"), false);
  assert.equal(canOrgRole("editor", "content.generate"), true);

  const foreign = resolveOrgBilling({
    userId,
    memberships: [membership(orgA, "owner")],
    requestedOrganizationId: orgC,
    requestedOrganizationIdPresent: true,
  });
  assert.equal(foreign.ok, false);
  if (!foreign.ok) assert.equal(foreign.status, 403);

  const suspended = resolveOrgBilling({
    userId,
    memberships: [membership(orgA, "owner", { suspended: true })],
  });
  assert.equal(suspended.ok, false);
  if (!suspended.ok) assert.equal(suspended.status, 410);
});

test("generation routes resolve organization on the server and map RPC billing errors", () => {
  for (const rel of [
    "app/api/generate/route.ts",
    "app/api/avis/route.ts",
    "app/api/calendrier/route.ts",
    "app/api/media/image/route.ts",
    "app/api/media/plv/route.ts",
    "app/api/media/video/route.ts",
  ]) {
    const src = read(rel);
    assert.match(src, /gateOrgGeneration/);
    assert.match(src, /attachRecordRpcScope/);
    assert.match(src, /classifyRecordRpcError/);
    assert.doesNotMatch(src, /p_organization_id:\s*body/);
    assert.doesNotMatch(src, /body\?\.organizationId|body\.organizationId/);
  }
  const gate = read("lib/server/org-generation-gate.ts");
  assert.match(gate, /orgBillingBlock/);
  assert.match(gate, /resolveMembershipForUser/);
  const account = read("lib/supabase/account-record.ts");
  assert.match(account, /kind === "blocked"/);
  assert.match(account, /orgBillingBlock/);
  assert.doesNotMatch(account, /if \(!resolved\.ok\) return null/);
});

test("legacy 4-arg and 5-arg wrappers stay compatible with the billing chain", () => {
  const sql = read("supabase/add-org-active-billing-v1.sql");
  const wrap = read("supabase/fix-preview-record-generation-4arg-org-billing-v1.sql");
  assert.match(wrap, /record_generation\(p_tool, p_title, p_content, p_demo, null::uuid\)/);
  assert.match(sql, /record_generation\(p_tool, p_title, p_content, p_demo, p_establishment_id, null\)/);
  assert.match(sql, /record_image_creation\(p_tool, p_title, p_content, p_demo, p_establishment_id, null\)/);
  assert.match(sql, /record_video_creation\(p_tool, p_title, p_content, p_demo, p_establishment_id, null\)/);
  assert.match(sql, /org_billing_for_user\(uid, p_organization_id\)/);
  const post = read("supabase/verify-org-active-billing-post-readonly.sql");
  assert.match(post, /rg5_chain_to_billing/);
  assert.match(post, /img5_chain_to_billing/);
  assert.match(post, /vid5_chain_to_billing/);
});

test("flag remains a preparation lock and isolated Preview keeps it blank", () => {
  const helper = read("lib/server/record-generation-args.ts");
  const isolated = read("lib/ops/preview-public-local.ts");
  const build = read("scripts/build-preview-public-local.mjs");
  assert.match(helper, /ORG_ACTIVE_BILLING_RPC === "1"/);
  assert.match(isolated, /ORG_ACTIVE_BILLING_RPC: ""/);
  assert.match(build, /ORG_ACTIVE_BILLING_RPC: ""/);
  assert.match(build, /NEXT_DIST_DIR/);
  assert.match(build, /\.next-preview-final/);
  assert.notEqual(process.env.ORG_ACTIVE_BILLING_RPC, "1");
});

test("RPC quota and organization errors stay fail-closed without a live generation", () => {
  assert.equal(classifyRecordRpcError({ message: "monthly quota reached" }, "x").kind, "quota");
  assert.equal(classifyRecordRpcError({ message: "organization selection required" }, "x").status, 409);
});
