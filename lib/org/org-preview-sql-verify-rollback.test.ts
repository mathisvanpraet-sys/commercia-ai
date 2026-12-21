import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

function read(rel: string) {
  return readFileSync(join(root, rel), "utf8");
}

test("pre-check covers signatures, owners, definer, search_path, execute, grants, RLS, helpers", () => {
  const sql = read("supabase/verify-org-active-billing-pre-readonly.sql");
  for (const needle of [
    "prosecdef",
    "search_path",
    "has_function_privilege",
    "subscriptions",
    "creations",
    "organizations",
    "organization_members",
    "pg_policy",
    "effective_subscription_plan",
    "suspended_at_present",
    "rg4",
    "record_admin_generation",
    "preview_record_generation_5arg",
    "rg5_calls_org_billing",
    "img5_calls_org_billing",
    "vid5_calls_org_billing",
  ]) {
    assert.match(sql, new RegExp(needle));
  }
  assert.doesNotMatch(sql, /::regprocedure/);
  assert.doesNotMatch(sql, /^\s*(insert|update|delete|drop|alter|create)\b/im);
});

test("post-check does not cast missing overloads and checks the 4-arg wrapper", () => {
  const sql = read("supabase/verify-org-active-billing-post-readonly.sql");
  assert.match(sql, /to_regprocedure\('public\.org_billing_for_user\(uuid,uuid\)'\)/);
  assert.match(sql, /rg4_wrapped_to_5arg/);
  assert.match(sql, /rg5_wraps_6arg/);
  assert.match(sql, /img5_wraps_6arg/);
  assert.match(sql, /vid5_wraps_6arg/);
  assert.match(sql, /rg6_calls_billing/);
  assert.match(sql, /img6_calls_billing/);
  assert.match(sql, /vid6_calls_billing/);
  assert.match(sql, /rg5_chain_to_billing/);
  assert.match(sql, /img5_chain_to_billing/);
  assert.match(sql, /vid5_chain_to_billing/);
  assert.match(sql, /org_billing_for_user\(uid, p_organization_id\)/);
  assert.match(sql, /billing_2arg_forbids_foreign/);
  assert.match(sql, /billing_2arg_blocks_suspended/);
  assert.match(sql, /rg6_blocks_viewer/);
  assert.match(sql, /img6_blocks_viewer/);
  assert.match(sql, /vid6_blocks_viewer/);
  assert.match(sql, /rg6_checks_establishment/);
  assert.match(sql, /service_role_billing_1arg/);
  assert.match(sql, /record_generation\(text,text,text,boolean,uuid,uuid\)/);
  assert.match(sql, /pg_get_userbyid\(p\.proowner\)/);
  assert.match(sql, /prosecdef/);
  assert.match(sql, /search_path/);
  assert.match(sql, /auth_delete/);
  assert.match(sql, /sr_insert/);
  assert.match(sql, /pg_get_expr\(pol\.polqual/);
  assert.match(sql, /effective_subscription_plan/);
  assert.match(sql, /suspended_at_present/);
  assert.doesNotMatch(sql, /::regprocedure/);
  assert.doesNotMatch(sql, /has_function_privilege\('[^']+',\s*'public\./);
  assert.doesNotMatch(sql, /^\s*(insert|update|delete|drop|alter|create)\b/im);
});

test("billing rollback restores Wave 7 LIMIT 1 and keeps historical overloads", () => {
  const sql = read("supabase/rollback-org-active-billing-v1.sql");
  assert.match(sql, /limit 1;/);
  assert.match(sql, /org_billing_for_user\(uid\)/);
  assert.match(sql, /drop function if exists public\.record_generation\(text, text, text, boolean, uuid, uuid\)/);
  assert.doesNotMatch(sql, /drop function if exists public\.record_generation\(text, text, text, boolean, uuid\);/);
  assert.doesNotMatch(sql, /drop function if exists public\.record_generation\(text, text, text, boolean\);/);
  assert.match(sql, /Does NOT drop 5-arg or historical 4-arg/);
});

test("suspension column rollback refuses to drop an active suspension flag", () => {
  const sql = read("supabase/rollback-org-suspension-v1.sql");
  assert.match(sql, /refuse drop suspended_at while a suspension flag is set/);
  assert.match(sql, /drop column if exists suspended_at/);
  assert.doesNotMatch(sql, /delete from public\.organizations/i);
});
