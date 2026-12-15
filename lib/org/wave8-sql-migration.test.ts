/**
 * Wave 8 — static analysis of add-org-primary-unique-v1.sql (NOT applied).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const sql = readFileSync(join(root, "supabase", "add-org-primary-unique-v1.sql"), "utf8");

test("migration is Preview-scoped and optional", () => {
  assert.match(sql, /DO NOT apply without explicit owner confirmation/i);
  assert.match(sql, /livffvwtlwlyrfqetbwz/);
  assert.match(sql, /Never run on Production/i);
  assert.match(sql, /syptbvgoahwbhxqotmdr/);
});

test("unique primary index is partial and rollback documented", () => {
  assert.match(sql, /create unique index if not exists establishments_one_primary_per_org/);
  assert.match(sql, /where is_primary = true and archived_at is null/);
  assert.match(sql, /drop index if exists establishments_one_primary_per_org/);
});

test("member unique index remains commented (optional second step)", () => {
  assert.match(sql, /-- create unique index if not exists organization_members_one_org_per_user/);
  assert.doesNotMatch(
    sql.replace(/--[^\n]*/g, ""),
    /create unique index if not exists organization_members_one_org_per_user/,
  );
});

test("pre-check for duplicate primaries is documented", () => {
  assert.match(sql, /having count\(\*\) > 1/);
});
