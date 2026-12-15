import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assertOrgAction, canOrgRole } from "./permissions.ts";

describe("org permissions matrix", () => {
  it("viewer can read but not generate or invite", () => {
    assert.equal(canOrgRole("viewer", "org.read"), true);
    assert.equal(canOrgRole("viewer", "campaigns.read"), true);
    assert.equal(canOrgRole("viewer", "content.generate"), false);
    assert.equal(canOrgRole("viewer", "members.invite"), false);
    assert.equal(canOrgRole("viewer", "establishments.write"), false);
  });

  it("editor can generate and write campaigns but not manage members", () => {
    assert.equal(canOrgRole("editor", "content.generate"), true);
    assert.equal(canOrgRole("editor", "campaigns.write"), true);
    assert.equal(canOrgRole("editor", "members.manage"), false);
    assert.equal(canOrgRole("editor", "org.billing"), false);
  });

  it("admin can invite but cannot delete org or billing", () => {
    assert.equal(canOrgRole("admin", "members.invite"), true);
    assert.equal(canOrgRole("admin", "establishments.write"), true);
    assert.equal(canOrgRole("admin", "org.billing"), false);
    assert.equal(canOrgRole("admin", "org.delete"), false);
  });

  it("owner has full access", () => {
    assert.equal(canOrgRole("owner", "org.billing"), true);
    assert.equal(canOrgRole("owner", "org.delete"), true);
    assert.equal(assertOrgAction("owner", "members.manage").ok, true);
  });

  it("assertOrgAction rejects insufficient roles", () => {
    const denied = assertOrgAction("viewer", "content.generate");
    assert.equal(denied.ok, false);
    if (!denied.ok) assert.match(denied.error, /Permission/i);
  });

  it("editor cannot manage members or invite (admin floor)", () => {
    assert.equal(canOrgRole("editor", "members.manage"), false);
    assert.equal(canOrgRole("editor", "members.invite"), false);
    assert.equal(canOrgRole("editor", "establishments.write"), false);
  });

  it("admin cannot take billing ownership actions", () => {
    assert.equal(canOrgRole("admin", "org.billing"), false);
    assert.equal(canOrgRole("admin", "org.delete"), false);
  });

  it("exhaustive matrix: every role × action matches floor", () => {
    const roles = ["viewer", "editor", "admin", "owner"] as const;
    const actions = [
      "org.read",
      "org.billing",
      "org.delete",
      "members.read",
      "members.invite",
      "members.manage",
      "establishments.read",
      "establishments.write",
      "campaigns.read",
      "campaigns.write",
      "content.generate",
      "content.edit",
      "content.view",
    ] as const;
    const expectedMin = {
      "org.read": "viewer",
      "org.billing": "owner",
      "org.delete": "owner",
      "members.read": "viewer",
      "members.invite": "admin",
      "members.manage": "admin",
      "establishments.read": "viewer",
      "establishments.write": "admin",
      "campaigns.read": "viewer",
      "campaigns.write": "editor",
      "content.generate": "editor",
      "content.edit": "editor",
      "content.view": "viewer",
    } as const;
    const rank = { viewer: 0, editor: 1, admin: 2, owner: 3 } as const;
    for (const role of roles) {
      for (const action of actions) {
        const allowed = rank[role] >= rank[expectedMin[action]];
        assert.equal(
          canOrgRole(role, action),
          allowed,
          `${role} × ${action} should be ${allowed}`,
        );
      }
    }
  });
});
