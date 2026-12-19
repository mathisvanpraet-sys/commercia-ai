import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { classifyOrgBillingServiceRoleProbe } from "./org-billing-service-role-probe.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

test("service_role permission denied means the billing RPC exists and stays closed", () => {
  const denied = classifyOrgBillingServiceRoleProbe("permission denied for function org_billing_for_user");
  assert.equal(denied.functionPresent, true);
  assert.equal(denied.serviceRoleExecuteDenied, true);
  assert.equal(denied.unexpectedServiceRoleSuccess, false);
});

test("missing billing RPC is not treated as a privilege success", () => {
  const missing = classifyOrgBillingServiceRoleProbe("Could not find the function public.org_billing_for_user");
  assert.equal(missing.functionPresent, false);
  assert.equal(missing.missingFunction, true);
  assert.equal(missing.serviceRoleExecuteDenied, false);
});

test("successful service_role billing call is an unexpected privilege expansion", () => {
  const ok = classifyOrgBillingServiceRoleProbe(null);
  assert.equal(ok.unexpectedServiceRoleSuccess, true);
  assert.equal(ok.serviceRoleExecuteDenied, false);
});

test("wave7 verifier no longer requires service_role EXECUTE on org_billing_for_user", () => {
  const src = readFileSync(join(root, "scripts/verify-preview-org-wave7.ts"), "utf8");
  const billing = readFileSync(join(root, "supabase/add-org-active-billing-v1.sql"), "utf8");
  assert.match(src, /classifyOrgBillingServiceRoleProbe/);
  assert.match(src, /service_role must not execute/);
  assert.doesNotMatch(src, /org_billing_for_user callable \(service role\)/);
  assert.match(src, /classifyOrgBillingServiceRoleProbe\(procError\?\.message/);
  assert.doesNotMatch(src, /billing mapping via org_billing_for_user/);
  assert.match(src, /from\("organization_members"\)/);
  assert.match(billing, /grant execute on function public\.org_billing_for_user\(uuid\) to authenticated;/);
  assert.doesNotMatch(
    billing,
    /grant execute on function public\.org_billing_for_user\(uuid\) to authenticated, service_role/,
  );
});
