import assert from "node:assert/strict";
import test from "node:test";
import { assertBusinessPlan } from "./business-plan.ts";

test("assertBusinessPlan tags non-Business with business_plan_required", () => {
  const denied = assertBusinessPlan("premium");
  assert.equal(denied.ok, false);
  if (!denied.ok) {
    assert.equal(denied.status, 403);
    assert.equal(denied.code, "business_plan_required");
    assert.match(denied.error, /Business/i);
  }
  assert.equal(assertBusinessPlan("business").ok, true);
});

test("org-route must not mask business_plan_required as invitee message", async () => {
  const { readFile } = await import("node:fs/promises");
  const src = await readFile(new URL("../server/org-route.ts", import.meta.url), "utf8");
  assert.match(src, /business_plan_required/);
  assert.match(src, /org_membership_required/);
  // Plan denial must be handled before the generic invitee 404 remap.
  const planIdx = src.indexOf("business_plan_required");
  const inviteIdx = src.indexOf("org_membership_required");
  assert.ok(planIdx > 0 && inviteIdx > planIdx);
});
