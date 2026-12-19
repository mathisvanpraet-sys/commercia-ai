import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

function read(rel: string) {
  return readFileSync(join(root, rel), "utf8");
}

test("Preview 4-arg record_generation wrapper keeps the historical signature and routes to 5-arg", () => {
  const sql = read("supabase/fix-preview-record-generation-4arg-org-billing-v1.sql");
  assert.match(sql, /NEVER apply on Production/);
  assert.match(sql, /DO NOT APPLY without explicit human GO/);
  assert.match(sql, /livffvwtlwlyrfqetbwz/);
  assert.doesNotMatch(sql, /^\s*drop function /im);
  assert.match(sql, /record_generation 5-arg required before wrapping 4-arg/);
  assert.match(
    sql,
    /return public\.record_generation\(p_tool, p_title, p_content, p_demo, null::uuid\);/,
  );
  assert.match(sql, /security definer/);
  assert.match(sql, /set search_path = public/);
  assert.match(
    sql,
    /revoke all on function public\.record_generation\(text, text, text, boolean\) from public, anon;/,
  );
  assert.match(
    sql,
    /grant execute on function public\.record_generation\(text, text, text, boolean\) to authenticated;/,
  );
  assert.doesNotMatch(sql, /where user_id = uid/);
  assert.doesNotMatch(sql, /insert into public\.usage_months/);
});

test("billing migration also wraps the historical 4-arg overload", () => {
  const sql = read("supabase/add-org-active-billing-v1.sql");
  assert.match(
    sql,
    /return public\.record_generation\(p_tool, p_title, p_content, p_demo, null::uuid\);/,
  );
  assert.doesNotMatch(sql, /drop function if exists public\.record_generation\(text, text, text, boolean\)/);
});

test("4-arg rollback restores the captured personal body and documents the bypass", () => {
  const sql = read("supabase/rollback-preview-record-generation-4arg-v1.sql");
  const live = read("supabase/harden-stripe-grace-entitlements.sql");
  assert.match(sql, /971d9020fac74efe6d35b8c0f9090321/);
  assert.match(sql, /reopens the personal quota path/);
  assert.match(sql, /where user_id = uid and usage_months\.period = usage_period/);
  assert.match(sql, /demo generations must not use record_generation/);
  assert.match(live, /where user_id = uid and usage_months\.period = usage_period/);
  assert.doesNotMatch(sql, /org_billing_for_user/);
});

test("app Preview routes never omit the 5th record_generation argument", () => {
  for (const rel of [
    "app/api/generate/route.ts",
    "app/api/avis/route.ts",
    "app/api/calendrier/route.ts",
  ]) {
    const src = read(rel);
    assert.match(src, /attachRecordRpcScope|attachEstablishmentRpcArg/);
    assert.match(src, /admin \? "record_admin_generation" : "record_generation"/);
  }
  const helper = read("lib/server/record-generation-args.ts");
  assert.match(helper, /always pass the 5th arg/);
});
