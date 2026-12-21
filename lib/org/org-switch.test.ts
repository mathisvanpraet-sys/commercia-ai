import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { establishmentBelongsToActiveOrganization } from "./org-switch.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

const orgA = "11111111-1111-4111-8111-111111111111";
const orgB = "22222222-2222-4222-8222-222222222222";

test("establishment snapshot from the previous organization is rejected after a switch", () => {
  assert.equal(establishmentBelongsToActiveOrganization(orgA, orgA), true);
  assert.equal(establishmentBelongsToActiveOrganization(orgA, orgB), false);
  assert.equal(establishmentBelongsToActiveOrganization(orgA, null), false);
  assert.equal(establishmentBelongsToActiveOrganization(undefined, orgB), false);
});

test("organization switch clears previous client caches before reload", () => {
  const switcher = readFileSync(join(root, "components/org/organization-switcher.tsx"), "utf8");
  const team = readFileSync(join(root, "components/org/team-workspace.tsx"), "utf8");
  const marketing = readFileSync(join(root, "components/org/marketing-workspace.tsx"), "utf8");
  const establishments = readFileSync(join(root, "components/org/establishments-workspace.tsx"), "utf8");
  const api = readFileSync(join(root, "lib/org/org-api.ts"), "utf8");
  assert.match(switcher, /usable === true/);
  assert.match(switcher, /clearOrganizationClientState/);
  assert.match(switcher, /parseOrgApiError/);
  assert.match(switcher, /interpretMembershipsResponse/);
  assert.match(api, /previous === next/);
  assert.match(team, /setMembers\(\[\]\)/);
  assert.match(team, /ORGANIZATION_CHANGED_EVENT/);
  assert.match(marketing, /setCampaigns\(\[\]\)/);
  assert.match(marketing, /ORGANIZATION_CHANGED_EVENT/);
  assert.match(establishments, /organizationId: organizationId/);
  assert.match(establishments, /readActiveEstablishment\(readConfirmedOrganizationId\(\)\)/);
});

test("owner suspension route is prepared and restore is not blocked by withBusinessOrg", () => {
  const route = readFileSync(join(root, "app/api/org/suspend/route.ts"), "utf8");
  const org = readFileSync(join(root, "lib/server/org.ts"), "utf8");
  const sql = readFileSync(join(root, "supabase/add-org-suspension-apply-v1.sql"), "utf8");
  assert.match(route, /setOrganizationSuspended/);
  assert.doesNotMatch(route, /from "@\/lib\/server\/org-route"/);
  assert.doesNotMatch(route, /await withBusinessOrg/);
  assert.match(org, /Seul le propriétaire peut suspendre/);
  assert.match(org, /org_set_suspended/);
  assert.match(org, /Cette organisation est suspendue/);
  assert.match(sql, /NEVER apply on Production/);
  assert.match(sql, /DO NOT APPLY without explicit human GO/);
  assert.match(sql, /grant execute on function public\.org_set_suspended/);
  assert.match(sql, /to service_role/);
  assert.doesNotMatch(sql, /disable row level security/i);
});
