import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("org migrations grant service_role insert after revoke from clients", async () => {
  const orgs = await readFile(new URL("../../supabase/add-organizations-v1.sql", import.meta.url), "utf8");
  const fix = await readFile(
    new URL("../../supabase/fix-org-service-role-grants-v1.sql", import.meta.url),
    "utf8",
  );
  assert.match(orgs, /grant select, insert, update, delete on table public\.organizations to service_role/i);
  assert.match(fix, /grant select, insert, update, delete on table public\.organizations to service_role/i);
  assert.match(fix, /NEVER Production/i);
  assert.match(fix, /42501/);
});

test("bootstrap surfaces 42501 as org_service_role_grant_missing", async () => {
  const src = await readFile(new URL("../server/org.ts", import.meta.url), "utf8");
  assert.match(src, /org_service_role_grant_missing/);
  assert.match(src, /42501/);
  assert.match(src, /fix-org-service-role-grants-v1\.sql/);
});
