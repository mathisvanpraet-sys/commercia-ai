import assert from "node:assert/strict";
import test from "node:test";
import { createInvitationToken, hashInvitationToken, normalizeInviteEmail } from "./invite-token.ts";
import { canOrgRole } from "./permissions.ts";
import { BUSINESS_ORG_LIMITS, orgRoleAtLeast } from "./limits.ts";

test("invitation tokens are unique and hashed", () => {
  const a = createInvitationToken();
  const b = createInvitationToken();
  assert.notEqual(a.raw, b.raw);
  assert.equal(hashInvitationToken(a.raw), a.hash);
  assert.notEqual(a.raw, a.hash);
  assert.ok(a.hash.length === 64);
});

test("Business org limits are frozen and positive", () => {
  assert.equal(BUSINESS_ORG_LIMITS.maxEstablishments, 5);
  assert.equal(BUSINESS_ORG_LIMITS.maxMembers, 10);
  assert.equal(BUSINESS_ORG_LIMITS.invitationTtlDays, 7);
});

test("role matrix protects owner and blocks viewer writes", () => {
  assert.equal(orgRoleAtLeast("owner", "admin"), true);
  assert.equal(canOrgRole("viewer", "campaigns.write"), false);
  assert.equal(canOrgRole("editor", "campaigns.write"), true);
  assert.equal(canOrgRole("admin", "members.invite"), true);
  assert.equal(canOrgRole("editor", "members.invite"), false);
  assert.equal(canOrgRole("owner", "org.billing"), true);
});

test("invite email normalized", () => {
  assert.equal(normalizeInviteEmail("  Ada@Shop.FR "), "ada@shop.fr");
});
