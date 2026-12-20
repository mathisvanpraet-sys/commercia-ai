import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("billing portal and account delete wire org.billing / org teardown guards", async () => {
  const portal = await readFile(new URL("../../app/api/billing/portal/route.ts", import.meta.url), "utf8");
  const checkout = await readFile(
    new URL("../../app/api/billing/checkout/route.ts", import.meta.url),
    "utf8",
  );
  const del = await readFile(new URL("../../app/api/account/delete/route.ts", import.meta.url), "utf8");
  const guards = await readFile(new URL("./org-account-guards.ts", import.meta.url), "utf8");
  const deleteGuard = await readFile(new URL("../org/account-delete-guard.ts", import.meta.url), "utf8");
  assert.match(portal, /assertOrgBillingOwner/);
  assert.match(checkout, /assertOrgBillingOwner/);
  assert.match(checkout, /usePortal/);
  assert.match(checkout, /idempotencyKey/);
  assert.match(checkout, /stripe_customer_id/);
  // Fail closed: org billing gate must not be skipped when admin client is null.
  assert.match(portal, /if\s*\(\s*!admin\s*\)/);
  assert.match(checkout, /if\s*\(\s*!admin\s*\)/);
  assert.doesNotMatch(portal, /if\s*\(\s*admin\s*\)\s*\{\s*const billingGate/);
  assert.doesNotMatch(checkout, /if\s*\(\s*admin\s*\)\s*\{\s*const billingGate/);
  assert.match(del, /assertAccountDeleteAllowed/);
  assert.match(guards, /billingUserId/);
  assert.match(guards, /assertAccountDeleteAllowed/);
  assert.match(deleteGuard, /collaborateurs/);
  assert.match(deleteGuard, /owned\.error/);
  assert.match(deleteGuard, /isMissingOrganizationsRelation/);
  assert.doesNotMatch(deleteGuard, /const \{ data: ownedOrgs \}/);
});
