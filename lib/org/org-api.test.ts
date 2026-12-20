import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { membershipsListHttpStatus, resolveActiveMembership } from "./active-membership.ts";
import { interpretMembershipsResponse } from "./org-api.ts";
import type { MembershipRecord } from "./active-membership.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const orgA = "11111111-1111-4111-8111-111111111111";
const orgB = "22222222-2222-4222-8222-222222222222";

function membership(organizationId: string, role: MembershipRecord["role"]): MembershipRecord {
  return {
    organizationId,
    role,
    billingUserId: "owner-" + organizationId.slice(0, 4),
    orgName: "Org " + organizationId.slice(0, 4),
    accessible: true,
    suspended: false,
  };
}

test("memberships list HTTP status matches the verified resolution", () => {
  assert.equal(membershipsListHttpStatus({ ok: false, none: true }), 200);
  assert.equal(
    membershipsListHttpStatus(resolveActiveMembership({ memberships: [membership(orgA, "owner")] })),
    200,
  );
  assert.equal(
    membershipsListHttpStatus(
      resolveActiveMembership({
        memberships: [membership(orgA, "owner"), membership(orgB, "admin")],
      }),
    ),
    409,
  );
  assert.equal(
    membershipsListHttpStatus(
      resolveActiveMembership({
        memberships: [membership(orgA, "owner")],
        requestedOrganizationId: orgB,
        requestedOrganizationIdPresent: true,
      }),
    ),
    403,
  );
});

test("client keeps memberships on HTTP 409 and uses the response status", () => {
  const selected = interpretMembershipsResponse(200, {
    memberships: [{ id: orgA, name: "Quai", role: "owner", usable: true }],
    activeOrganizationId: orgA,
    status: 200,
  });
  assert.equal(selected.activeOrganizationId, orgA);
  assert.equal(selected.memberships.length, 1);
  assert.equal(selected.error, "");

  const pending = interpretMembershipsResponse(409, {
    memberships: [
      { id: orgA, name: "Quai", role: "owner", usable: true },
      { id: orgB, name: "Port", role: "admin", usable: true },
    ],
    selectionRequired: true,
    error: "Plusieurs organisations sont associées à ce compte. Sélectionnez l'organisation active.",
    status: 409,
  });
  assert.equal(pending.memberships.length, 2);
  assert.equal(pending.activeOrganizationId, null);
  assert.equal(pending.clearConfirmed, true);
  assert.match(pending.error, /Sélectionnez/);

  const denied = interpretMembershipsResponse(503, {
    error: "Lecture des appartenances organisation impossible.",
  });
  assert.deepEqual(denied.memberships, []);
  assert.equal(denied.clearConfirmed, true);
});

test("memberships route returns the resolution HTTP status and the client reads it", () => {
  const route = readFileSync(join(root, "app/api/org/memberships/route.ts"), "utf8");
  const switcher = readFileSync(join(root, "components/org/organization-switcher.tsx"), "utf8");
  assert.match(route, /\{ status: resolved\.status \}/);
  assert.match(route, /status: resolved\.status/);
  assert.match(switcher, /interpretMembershipsResponse\(response\.status, data\)/);
  assert.doesNotMatch(switcher, /data\.status === "number"/);
});
