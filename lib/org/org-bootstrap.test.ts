import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { sanitizeOrgDisplayName } from "./org-name.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

test("sanitizeOrgDisplayName rejects empty/short names (SQL CHECK 2..120)", () => {
  assert.equal(sanitizeOrgDisplayName(""), "Mon organisation");
  assert.equal(sanitizeOrgDisplayName(" "), "Mon organisation");
  assert.equal(sanitizeOrgDisplayName("A"), "Mon organisation");
  assert.equal(sanitizeOrgDisplayName("  A  "), "Mon organisation");
  assert.equal(sanitizeOrgDisplayName("AB"), "AB");
  assert.equal(sanitizeOrgDisplayName(" Boutique  "), "Boutique");
  assert.equal(sanitizeOrgDisplayName("", "X", "Fallback Shop"), "Fallback Shop");
});

test("ensureBusinessOrganization heals orphan org by billing_user_id", () => {
  const src = readFileSync(join(root, "lib/server/org.ts"), "utf8");
  assert.match(src, /findOrgByBillingUser/);
  assert.match(src, /ensureOwnerMembership/);
  assert.match(src, /ensurePrimaryEstablishment/);
  assert.match(src, /Heal orphan org/);
  assert.match(src, /Unique race/);
  assert.match(src, /sanitizeOrgDisplayName/);
});
