/**
 * Wave 8 — SIMULATED multi-org validation (no OpenAI, no Stripe, no Supabase, no network).
 * Marker: TEST_ONLY_ORG_SIMULATION_v1
 */
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BUSINESS_ORG_LIMITS } from "./limits.ts";
import { canOrgRole } from "./permissions.ts";
import {
  ORG_SIMULATION_MARKER,
  acceptInvite,
  addCampaign,
  addEstablishment,
  archiveEstablishment,
  assertAction,
  changeMemberRole,
  concurrentDebits,
  createBusinessOrg,
  createOrgSimulator,
  invite,
  listCampaigns,
  listEstablishments,
  refuseInvite,
  revokeInvite,
  setPrimary,
  simulateGeneration,
} from "./wave8-org-simulator.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

describe("Wave 8 SIMULATED — marker & production safety", () => {
  it("simulator is marked TEST_ONLY", () => {
    const store = createOrgSimulator();
    assert.equal(store.marker, ORG_SIMULATION_MARKER);
    assert.equal(ORG_SIMULATION_MARKER, "TEST_ONLY_ORG_SIMULATION_v1");
  });

  it("API routes never import the simulator (Production-safe)", () => {
    const apiRoot = join(root, "app", "api");
    const stack = [apiRoot];
    const offenders: string[] = [];
    while (stack.length) {
      const dir = stack.pop()!;
      for (const name of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, name.name);
        if (name.isDirectory()) stack.push(full);
        else if (name.name.endsWith(".ts") && !name.name.endsWith(".test.ts")) {
          const src = readFileSync(full, "utf8");
          if (src.includes("wave8-org-simulator") || src.includes(ORG_SIMULATION_MARKER)) {
            offenders.push(full.replace(root, ""));
          }
        }
      }
    }
    assert.deepEqual(offenders, []);
  });
});

describe("Wave 8 SIMULATED — role matrix", () => {
  it("matches product expectations for Owner/Admin/Editor/Viewer", () => {
    assert.equal(canOrgRole("viewer", "content.generate"), false);
    assert.equal(canOrgRole("viewer", "campaigns.write"), false);
    assert.equal(canOrgRole("viewer", "members.manage"), false);
    assert.equal(canOrgRole("editor", "content.generate"), true);
    assert.equal(canOrgRole("editor", "members.manage"), false);
    assert.equal(canOrgRole("editor", "org.billing"), false);
    assert.equal(canOrgRole("admin", "members.invite"), true);
    assert.equal(canOrgRole("admin", "org.billing"), false);
    assert.equal(canOrgRole("admin", "org.delete"), false);
    assert.equal(canOrgRole("owner", "org.billing"), true);
  });
});

describe("Wave 8 SIMULATED — invitations lifecycle", () => {
  it("invite → accept Editor; refuse Viewer; revoke pending; expire", () => {
    const store = createOrgSimulator();
    const org = createBusinessOrg(store, {
      ownerId: "owner1",
      ownerEmail: "owner@test.local",
      name: "Org A",
      textLimit: 1000,
      imageLimit: 150,
    });

    const invEditor = invite(store, "owner1", "editor@test.local", "editor");
    assert.equal(invEditor.ok, true);
    if (!invEditor.ok) return;
    const accepted = acceptInvite(
      store,
      invEditor.invitation.token,
      "editor1",
      "editor@test.local",
    );
    assert.equal(accepted.ok, true);
    if (accepted.ok) assert.equal(accepted.role, "editor");

    const invViewer = invite(store, "owner1", "viewer@test.local", "viewer");
    assert.equal(invViewer.ok, true);
    if (!invViewer.ok) return;
    const refused = refuseInvite(store, invViewer.invitation.token, "viewer@test.local");
    assert.equal(refused.ok, true);
    const acceptAfterRefuse = acceptInvite(
      store,
      invViewer.invitation.token,
      "viewer1",
      "viewer@test.local",
    );
    assert.equal(acceptAfterRefuse.ok, false);

    const invPending = invite(store, "owner1", "pending@test.local", "editor");
    assert.equal(invPending.ok, true);
    if (!invPending.ok) return;
    assert.equal(revokeInvite(store, "owner1", invPending.invitation.id).ok, true);
    assert.equal(
      acceptInvite(store, invPending.invitation.token, "pending1", "pending@test.local").ok,
      false,
    );

    const invExpire = invite(store, "owner1", "old@test.local", "viewer");
    assert.equal(invExpire.ok, true);
    if (!invExpire.ok) return;
    const past = invExpire.invitation.expiresAt + 1;
    assert.equal(
      acceptInvite(store, invExpire.invitation.token, "old1", "old@test.local", past).ok,
      false,
    );
    assert.ok(org.members.some((m) => m.userId === "editor1"));
  });

  it("admin cannot invite admin; ownership transfer disabled", () => {
    const store = createOrgSimulator();
    createBusinessOrg(store, {
      ownerId: "o",
      ownerEmail: "o@t.local",
      name: "X",
      textLimit: 80,
      imageLimit: 20,
    });
    const invAdmin = invite(store, "o", "a@t.local", "admin");
    assert.equal(invAdmin.ok, true);
    if (!invAdmin.ok) return;
    acceptInvite(store, invAdmin.invitation.token, "admin1", "a@t.local");
    assert.equal(invite(store, "admin1", "x@t.local", "admin").ok, false);
    assert.equal(changeMemberRole(store, "admin1", "o", "editor").ok, false);
    assert.equal(changeMemberRole(store, "o", "admin1", "owner" as "editor").ok, false);
  });
});

describe("Wave 8 SIMULATED — shared quotas", () => {
  it("debits billing owner pool; viewer blocked; fail does not debit", () => {
    const store = createOrgSimulator();
    createBusinessOrg(store, {
      ownerId: "bill",
      ownerEmail: "bill@t.local",
      name: "Shared",
      textLimit: 3,
      imageLimit: 2,
    });
    const inv = invite(store, "bill", "ed@t.local", "editor");
    assert.ok(inv.ok);
    if (!inv.ok) return;
    acceptInvite(store, inv.invitation.token, "ed", "ed@t.local");
    const invV = invite(store, "bill", "v@t.local", "viewer");
    assert.ok(invV.ok);
    if (!invV.ok) return;
    acceptInvite(store, invV.invitation.token, "vw", "v@t.local");

    const fail = simulateGeneration(store, "ed", "text", "provider_fail");
    assert.equal(fail.ok, false);
    assert.equal(fail.debited, false);

    const ok1 = simulateGeneration(store, "ed", "text", "success");
    assert.equal(ok1.ok, true);
    if (ok1.ok) {
      assert.equal(ok1.billingUserId, "bill");
      assert.equal(ok1.used, 1);
    }

    const viewer = simulateGeneration(store, "vw", "text", "success");
    assert.equal(viewer.ok, false);
    if (!viewer.ok) assert.equal(viewer.error, "viewer_blocked");
    assert.equal(viewer.debited, false);

    simulateGeneration(store, "ed", "text", "success");
    simulateGeneration(store, "bill", "text", "success");
    const exhausted = simulateGeneration(store, "ed", "text", "success");
    assert.equal(exhausted.ok, false);
    if (!exhausted.ok) assert.equal(exhausted.error, "quota_exhausted");
  });

  it("concurrent collaborators respect shared limit (FOR UPDATE model)", async () => {
    const store = createOrgSimulator();
    const org = createBusinessOrg(store, {
      ownerId: "o",
      ownerEmail: "o@t.local",
      name: "Race",
      textLimit: 5,
      imageLimit: 0,
    });
    const outcome = await concurrentDebits(
      org.textQuota,
      Array.from({ length: 20 }, () => ({ succeed: true as const })),
    );
    assert.equal(outcome.accepted, 5);
    assert.equal(outcome.rejected, 15);
    assert.equal(outcome.finalUsed, 5);
  });
});

describe("Wave 8 SIMULATED — isolation between two orgs", () => {
  it("blocks cross-org establishments, campaigns, members, quotas", () => {
    const store = createOrgSimulator();
    const a = createBusinessOrg(store, {
      ownerId: "a",
      ownerEmail: "a@t.local",
      name: "Alpha",
      textLimit: 10,
      imageLimit: 5,
    });
    const b = createBusinessOrg(store, {
      ownerId: "b",
      ownerEmail: "b@t.local",
      name: "Beta",
      textLimit: 10,
      imageLimit: 5,
    });
    addCampaign(store, "a", "Camp A", a.establishments[0].id);
    addCampaign(store, "b", "Camp B", b.establishments[0].id);

    assert.equal(listEstablishments(store, "a", b.id).ok, false);
    assert.equal(listCampaigns(store, "a", b.id).ok, false);
    assert.equal(listEstablishments(store, "b", a.id).ok, false);
    assert.equal(assertAction(store, "a", "members.manage").ok, true);
    // A cannot manage B
    store.userOrg.set("a", a.id);
    const cross = changeMemberRole(store, "a", "b", "editor");
    assert.equal(cross.ok, false);

    simulateGeneration(store, "a", "text", "success");
    assert.equal(a.textQuota.used, 1);
    assert.equal(b.textQuota.used, 0);
  });
});

describe("Wave 8 SIMULATED — establishments & marketing limits", () => {
  it("enforces 5 establishments, primary rules, 50 campaigns, association", () => {
    const store = createOrgSimulator();
    createBusinessOrg(store, {
      ownerId: "o",
      ownerEmail: "o@t.local",
      name: "Limits",
      textLimit: 100,
      imageLimit: 10,
    });
    // already 1 primary
    for (let i = 0; i < 4; i++) {
      assert.equal(addEstablishment(store, "o", `Shop ${i}`).ok, true);
    }
    assert.equal(addEstablishment(store, "o", "Overflow").ok, false);

    const m = assertAction(store, "o", "establishments.write");
    assert.ok(m.ok);
    if (!m.ok) return;
    const secondary = m.org.establishments.find((e) => !e.isPrimary);
    assert.ok(secondary);
    if (!secondary) return;
    assert.equal(setPrimary(store, "o", secondary.id).ok, true);
    const formerPrimary = m.org.establishments.find((e) => e.id !== secondary.id && !e.archivedAt);
    assert.ok(formerPrimary);
    if (!formerPrimary) return;
    assert.equal(archiveEstablishment(store, "o", secondary.id).ok, false); // now primary
    assert.equal(archiveEstablishment(store, "o", formerPrimary.id).ok, true);

    for (let i = 0; i < BUSINESS_ORG_LIMITS.maxCampaignsActive; i++) {
      const r = addCampaign(store, "o", `C${i}`, secondary.id);
      assert.equal(r.ok, true);
    }
    assert.equal(addCampaign(store, "o", "overflow", secondary.id).ok, false);
    assert.equal(addCampaign(store, "o", "bad", "est_foreign").ok, false);
  });

  it("enforces 10 members limit", () => {
    const store = createOrgSimulator();
    createBusinessOrg(store, {
      ownerId: "o",
      ownerEmail: "o@t.local",
      name: "Team",
      textLimit: 10,
      imageLimit: 0,
    });
    for (let i = 0; i < BUSINESS_ORG_LIMITS.maxMembers - 1; i++) {
      const inv = invite(store, "o", `u${i}@t.local`, "viewer");
      assert.equal(inv.ok, true);
      if (!inv.ok) return;
      assert.equal(acceptInvite(store, inv.invitation.token, `u${i}`, `u${i}@t.local`).ok, true);
    }
    assert.equal(invite(store, "o", "overflow@t.local", "viewer").ok, false);
  });
});

describe("Wave 8 SIMULATED — editor cannot escalate rights", () => {
  it("editor cannot invite or manage members", () => {
    const store = createOrgSimulator();
    createBusinessOrg(store, {
      ownerId: "o",
      ownerEmail: "o@t.local",
      name: "Esc",
      textLimit: 5,
      imageLimit: 0,
    });
    const inv = invite(store, "o", "e@t.local", "editor");
    assert.ok(inv.ok);
    if (!inv.ok) return;
    acceptInvite(store, inv.invitation.token, "ed", "e@t.local");
    assert.equal(invite(store, "ed", "x@t.local", "viewer").ok, false);
    assert.equal(changeMemberRole(store, "ed", "o", "editor").ok, false);
    assert.equal(addEstablishment(store, "ed", "Nope").ok, false);
  });
});
