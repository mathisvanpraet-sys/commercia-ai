import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { resolveRateLimitPolicy } from "../server/request-guard-policy.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

function read(rel: string) {
  return readFileSync(join(root, rel), "utf8");
}

function assertReadonly(sql: string) {
  assert.doesNotMatch(sql, /^\s*(insert|update|delete|drop|alter|create|grant|revoke|truncate)\b/im);
  assert.doesNotMatch(sql, /::regprocedure/);
}

test("Wave B guard migration forces RLS and caps generate:videos at 6/min", () => {
  const sql = read("supabase/add-api-request-guards.sql");
  assert.match(sql, /NEVER apply on Production/);
  assert.match(sql, /livffvwtlwlyrfqetbwz/);
  for (const table of [
    "api_rate_windows",
    "api_operation_locks",
    "api_idempotency_keys",
    "api_cost_events",
  ]) {
    assert.match(sql, new RegExp(`alter table public\\.${table} force row level security`, "i"));
  }
  const videosIdx = sql.indexOf("if v_bucket in ('generate:videos', 'image:videos')");
  const regexIdx = sql.indexOf("if v_bucket ~ '^(generate|image):[a-z0-9_-]{1,40}$'");
  assert.ok(videosIdx >= 0 && regexIdx > videosIdx);
  assert.match(sql, /rate_limit := 6;\s*window_seconds := 60;/);
  assert.deepEqual(resolveRateLimitPolicy("generate:videos"), { limit: 6, windowSeconds: 60 });
  assert.deepEqual(resolveRateLimitPolicy("image:videos"), { limit: 6, windowSeconds: 60 });
  assert.doesNotMatch(sql, /create or replace function public\.record_generation/);
  assert.doesNotMatch(sql, /alter table public\.subscriptions/i);
  assert.doesNotMatch(sql, /alter table public\.usage_months/i);
  assert.doesNotMatch(sql, /organization_invitations/);
  assert.doesNotMatch(sql, /is_org_member/);
});

test("Wave B rollback drops only guard objects and keeps Wave A/C functions", () => {
  const sql = read("supabase/rollback-api-request-guards-v1.sql");
  assert.match(sql, /NEVER apply on Production/);
  assert.match(sql, /drop function if exists public\.claim_rate_limit\(text, integer, integer\)/);
  assert.match(sql, /drop table if exists public\.api_rate_windows/);
  assert.match(sql, /drop table if exists public\.api_cost_events/);
  assert.match(sql, /does NOT drop Wave A objects/i);
  assert.match(sql, /does NOT drop Wave C objects/i);
  assert.doesNotMatch(sql, /drop function if exists public\.record_generation/);
  assert.doesNotMatch(sql, /drop table if exists public\.creations/);
  assert.doesNotMatch(sql, /drop table if exists public\.organization_invitations/);
  assert.doesNotMatch(sql, /drop table if exists public\.organizations/);
  assert.match(sql, /rollback-ip-rate-windows-v1\.sql/);
});

test("IP rollback drops only IP guard objects", () => {
  const sql = read("supabase/rollback-ip-rate-windows-v1.sql");
  assert.match(sql, /NEVER apply on Production/);
  assert.match(sql, /drop function if exists public\.claim_ip_rate_limit\(text, text\)/);
  assert.match(sql, /drop function if exists public\.api_ip_rate_policy\(text\)/);
  assert.match(sql, /drop table if exists public\.api_ip_rate_windows/);
  assert.doesNotMatch(sql, /drop table if exists public\.api_rate_windows/);
  assert.doesNotMatch(sql, /record_generation/);
  assert.doesNotMatch(sql, /organization_invitations/);
});

test("creations/invitations verify script checks owner-only policies, FORCE RLS, and missing invitations", () => {
  const sql = read("supabase/verify-harden-creations-invitations-readonly.sql");
  assertReadonly(sql);
  assert.match(sql, /relforcerowsecurity as rls_forced/);
  assert.match(sql, /owner_only/);
  assert.match(sql, /not ilike '%is_org_member%'/);
  assert.match(sql, /auth\.uid/);
  assert.match(sql, /to_regclass\('public\.organization_invitations'\) is not null/);
  assert.match(sql, /when to_regclass\('public\.organization_invitations'\) is null then null/);
  assert.match(sql, /auth_token_hash_select/);
  assert.match(sql, /invitations_rls_forced/);
});

test("IP/Wave B verify script stays readable when tables or RPCs are absent", () => {
  const sql = read("supabase/verify-ip-rate-windows-readonly.sql");
  assertReadonly(sql);
  assert.match(sql, /relforcerowsecurity as rls_forced/);
  assert.match(sql, /when to_regclass\('public\.api_ip_rate_windows'\) is null then null/);
  assert.match(sql, /when to_regprocedure\('public\.claim_ip_rate_limit\(text,text\)'\) is null then null/);
  assert.match(sql, /when to_regprocedure\('public\.claim_rate_limit\(text,integer,integer\)'\) is null then null/);
  assert.match(sql, /has_function_privilege\('service_role', 'public\.claim_ip_rate_limit\(text,text\)', 'EXECUTE'\)/);
  assert.match(sql, /has_function_privilege\('authenticated', 'public\.claim_rate_limit\(text,integer,integer\)', 'EXECUTE'\)/);
  assert.match(sql, /api_operation_locks/);
  assert.match(sql, /api_idempotency_keys/);
  assert.match(sql, /api_cost_events/);
  assert.match(sql, /when to_regprocedure\('public\.api_ip_rate_policy\(text\)'\) is null then null/);
});

test("Preview SQL order keeps Wave A quotas, Wave B guards, then Wave C hardenings", () => {
  const docs = read("docs/production-launch/prep-code-hardening-2026-12-20.md");
  const order = docs.slice(docs.indexOf("## Dépendances et ordre d’application"));
  const waveBIdx = order.indexOf("supabase/add-api-request-guards.sql");
  const ip = order.indexOf("supabase/add-ip-rate-windows-v1.sql");
  const creations = order.indexOf("supabase/harden-creations-select-owner-v1.sql");
  const invitations = order.indexOf("supabase/harden-org-invitations-select-v1.sql");
  assert.ok(waveBIdx >= 0 && ip > waveBIdx && creations > ip && invitations > creations);
  assert.match(docs, /Wave A/);
  assert.match(docs, /Wave C/);
  assert.match(docs, /rollback-api-request-guards-v1\.sql/);
  assert.match(docs, /rollback-ip-rate-windows-v1\.sql/);
  assert.match(docs, /livffvwtlwlyrfqetbwz/);
  assert.match(docs, /syptbvgoahwbhxqotmdr/);
  assert.match(docs, /B2[\s\S]*appliquée/);
  assert.match(docs, /B3[\s\S]*appliquée/);
  assert.match(docs, /H1[\s\S]*appliquée/);
  assert.match(docs, /H2[\s\S]*appliquée/);
  assert.match(docs, /record_image_creation\(4\)[\s\S]*absent/);
  assert.match(docs, /signatures 5 et 6 arguments/);
  assert.match(docs, /owner_only/);
  assert.match(docs, /token_hash/);
  assert.match(docs, /FORCE RLS/);
  assert.match(docs, /Production[\s\S]*gelée/);
  assert.match(docs, /H1 ni H2/);
  assert.doesNotMatch(docs, /Tant que ces scripts ne sont pas appliqués/);
  const ipSql = read("supabase/add-ip-rate-windows-v1.sql");
  assert.match(ipSql, /Apply AFTER supabase\/add-api-request-guards\.sql/);
  const invitationsSql = read("supabase/harden-org-invitations-select-v1.sql");
  assert.match(invitationsSql, /is_org_member/);
  assert.match(invitationsSql, /Requires Wave C/);
  const creationsSql = read("supabase/harden-creations-select-owner-v1.sql");
  assert.match(creationsSql, /Re-apply this file after any Wave C re-apply/);
  const waveB = read("supabase/add-api-request-guards.sql");
  assert.doesNotMatch(waveB, /drop table/i);
  const waveA = read("supabase/add-stripe-payment-grace.sql");
  assert.doesNotMatch(waveA, /api_rate_windows/);
  const migrations = read("docs/production-launch/production-supabase-migrations.md");
  assert.match(migrations, /livffvwtlwlyrfqetbwz/);
  assert.match(migrations, /syptbvgoahwbhxqotmdr/);
  assert.match(migrations, /B2, B3, H1, H2 \*\*applied\*\*/);
  assert.match(migrations, /record_image_creation\(4\)` absent/);
  assert.match(migrations, /Frozen/);
  assert.match(migrations, /not applied/);
});

test("Preview apply procedure stays Preview-only and lists Wave A/B/C stop gates", () => {
  const docs = read("docs/production-launch/preview-sql-apply-procedure.md");
  assert.match(docs, /livffvwtlwlyrfqetbwz/);
  assert.match(docs, /syptbvgoahwbhxqotmdr/);
  assert.match(docs, /aucun SQL d’écriture/);
  assert.match(docs, /B2[\s\S]*appliquée/);
  assert.match(docs, /B3[\s\S]*appliquée/);
  assert.match(docs, /H1[\s\S]*appliquée/);
  assert.match(docs, /H2[\s\S]*appliquée/);
  assert.match(docs, /record_image_creation\(4\)[\s\S]*absent/);
  assert.match(docs, /signatures 5 et 6 arguments/);
  assert.match(docs, /Ne pas recréer/);
  assert.match(docs, /owner_only|propriétaire uniquement/);
  assert.match(docs, /token_hash/);
  assert.match(docs, /FORCE RLS/);
  assert.match(docs, /Production[\s\S]*gelée|Production[\s\S]*non appliquées/);
  assert.doesNotMatch(docs, /Aucun SQL n’a été exécuté/);
  assert.doesNotMatch(docs, /B2\/B3\/H1\/H2 n’étaient pas appliqués/);
  const order = docs.slice(docs.indexOf("## 1. Ordre exact"));
  const a1 = order.indexOf("add-stripe-payment-grace.sql");
  const a5 = order.indexOf("add-image-creation-rpc.sql");
  const b1 = order.indexOf("add-marketing-calendar.sql");
  const b2 = order.indexOf("add-api-request-guards.sql");
  const b3 = order.indexOf("add-ip-rate-windows-v1.sql");
  const c1 = order.indexOf("add-organizations-v1.sql");
  const c2 = order.indexOf("add-org-shared-quotas-compat-v1.sql");
  const h1 = order.indexOf("harden-creations-select-owner-v1.sql");
  const h2 = order.indexOf("harden-org-invitations-select-v1.sql");
  assert.ok(a1 >= 0 && a5 > a1 && b1 > a5 && b2 > b1 && b3 > b2 && c1 > b3 && c2 > c1 && h1 > c2 && h2 > h1);
  assert.match(docs, /Ne pas appliquer[\s\S]*add-org-shared-quotas-v1\.sql/);
  assert.match(docs, /apply Preview SQL/);
  assert.match(docs, /rpc_record_image_5[\s\S]*rpc_record_image_6/);
  assert.match(docs, /Checkpoint A5 obsolète/);
  const inventory = read("supabase/verify-preview-migration-inventory-readonly.sql");
  assert.doesNotMatch(inventory, /^\s*(insert|update|delete|drop|alter|create|grant|revoke|truncate)\b/im);
  assert.doesNotMatch(inventory, /::regprocedure/);
  assert.match(inventory, /to_regclass\('public\.organization_invitations'\) is null then null/);
  assert.match(inventory, /rpc_record_image_4/);
  assert.match(inventory, /rpc_record_image_5/);
  assert.match(inventory, /rpc_record_image_6/);
  assert.match(inventory, /record_image_creation\(text,text,text,boolean,uuid\)/);
  assert.match(inventory, /record_image_creation\(text,text,text,boolean,uuid,uuid\)/);
  assert.match(inventory, /'creations'/);
  assert.match(inventory, /'organization_invitations'/);
  assert.match(inventory, /owner_only/);
  assert.match(inventory, /auth_token_hash_select/);
  assert.match(inventory, /NEVER run on Production/);
});
