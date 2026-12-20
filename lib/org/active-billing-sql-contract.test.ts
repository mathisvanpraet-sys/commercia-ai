import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

function read(rel: string) {
  return readFileSync(join(root, rel), "utf8");
}

test("active billing migration keeps old overloads and adds unambiguous 6-arg RPCs", () => {
  const sql = read("supabase/add-org-active-billing-v1.sql");
  assert.match(sql, /NEVER apply on Production/);
  assert.match(sql, /DO NOT APPLY without explicit human GO/);
  assert.match(sql, /apply add-org-suspension-v1.sql first/);
  assert.doesNotMatch(sql, /^\s*drop function /im);
  assert.match(sql, /create or replace function public\.org_billing_for_user\(\s*p_user uuid,\s*p_organization_id uuid\s*\)/);
  assert.match(sql, /auth\.uid\(\) is not null and p_user is distinct from auth\.uid\(\)/);
  assert.match(sql, /organization selection required/);
  assert.match(sql, /organization suspended/);
  assert.match(sql, /organization inaccessible/);
  assert.match(sql, /raise exception 'forbidden'/);
  assert.doesNotMatch(sql, /^\s*limit 1\s*;/im);
  assert.match(sql, /p_establishment_id uuid,\s*p_organization_id uuid/);
  assert.match(sql, /record_generation\(p_tool, p_title, p_content, p_demo, p_establishment_id, null\)/);
  assert.match(sql, /grant execute on function public\.record_generation\(text, text, text, boolean, uuid, uuid\) to authenticated/);
  assert.match(sql, /grant execute on function public\.org_billing_for_user\(uuid, uuid\) to authenticated;/);
  assert.doesNotMatch(sql, /grant execute on function public\.org_billing_for_user\(uuid, uuid\) to authenticated, service_role/);
  assert.match(sql, /security definer/);
  assert.match(sql, /set search_path = public/);
});

test("suspension migrations stay additive and service_role only", () => {
  const flag = read("supabase/add-org-suspension-v1.sql");
  const apply = read("supabase/add-org-suspension-apply-v1.sql");
  assert.match(flag, /add column if not exists suspended_at/);
  assert.doesNotMatch(flag, /drop function/i);
  assert.match(apply, /org_set_suspended/);
  assert.match(apply, /security definer/);
  assert.match(apply, /set search_path = public/);
  assert.match(apply, /grant execute on function public\.org_set_suspended\(uuid, boolean\) to service_role/);
  assert.match(apply, /revoke all on function public\.org_set_suspended\(uuid, boolean\) from public, anon, authenticated/);
  assert.doesNotMatch(apply, /to authenticated/);
});

test("rollback drops only additive overloads and keeps 5-arg functions", () => {
  const sql = read("supabase/rollback-org-active-billing-v1.sql");
  assert.match(sql, /drop function if exists public\.record_generation\(text, text, text, boolean, uuid, uuid\)/);
  assert.match(sql, /drop function if exists public\.org_billing_for_user\(uuid, uuid\)/);
  assert.doesNotMatch(sql, /drop function if exists public\.record_generation\(text, text, text, boolean, uuid\);/);
  assert.match(sql, /create or replace function public\.record_generation\(/);
  assert.match(sql, /create or replace function public\.record_image_creation\(/);
  assert.match(sql, /create or replace function public\.record_video_creation\(/);
  assert.match(sql, /limit 1;/);
  assert.match(sql, /Does NOT drop 5-arg or historical 4-arg/);
});

test("organization RPC arg stays off until the SQL flag is enabled", () => {
  const helper = read("lib/server/record-generation-args.ts");
  assert.match(helper, /ORG_ACTIVE_BILLING_RPC === "1"/);
  assert.match(helper, /if \(!isOrgActiveBillingRpcEnabled\(options\)\) return;/);
});

test("live record RPCs use JWT client args from the server-resolved organization", () => {
  const generate = read("app/api/generate/route.ts");
  const image = read("app/api/media/image/route.ts");
  const video = read("app/api/media/video/route.ts");
  const plv = read("app/api/media/plv/route.ts");
  const avis = read("app/api/avis/route.ts");
  const calendrier = read("app/api/calendrier/route.ts");
  const adminSql = read("supabase/harden-admin-allowlist.sql");
  for (const src of [generate, avis, calendrier]) {
    assert.match(src, /if \(!admin\) \{\s*attachRecordRpcScope/);
    assert.match(src, /organizationId/);
    assert.match(src, /admin \? "record_admin_generation" : "record_generation"/);
    assert.doesNotMatch(src, /body\?\.organizationId|body\.organizationId/);
  }
  assert.match(image, /attachRecordRpcScope/);
  assert.match(plv, /attachRecordRpcScope/);
  assert.match(video, /attachRecordRpcScope/);
  assert.match(read("lib/server/record-generation-args.ts"), /ORG_ACTIVE_BILLING_RPC === "1"/);
  assert.match(image, /callRecordRpc\([\s\S]*"record_image_creation"/);
  assert.match(plv, /callRecordRpc\([\s\S]*"record_image_creation"/);
  assert.match(video, /callRecordRpc\([\s\S]*"record_video_creation"/);
  assert.match(adminSql, /record_admin_generation\(\s*p_tool text,\s*p_title text,\s*p_content text,\s*p_demo boolean\s*\)/);
  assert.doesNotMatch(generate, /org_billing_for_user/);
  assert.doesNotMatch(image, /p_user:/);
});

test("subscriptions remain select-only for authenticated users in schema grants", () => {
  const schema = read("supabase/schema.sql");
  assert.match(schema, /grant select on table public\.subscriptions to authenticated;/);
  assert.doesNotMatch(schema, /grant .*update.* on table public\.subscriptions to authenticated/i);
  assert.doesNotMatch(schema, /grant .*insert.* on table public\.subscriptions to authenticated/i);
});
