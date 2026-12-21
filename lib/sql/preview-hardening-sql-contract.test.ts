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
  const waveBIdx = docs.indexOf("supabase/add-api-request-guards.sql");
  const ip = docs.indexOf("supabase/add-ip-rate-windows-v1.sql");
  const creations = docs.indexOf("supabase/harden-creations-select-owner-v1.sql");
  const invitations = docs.indexOf("supabase/harden-org-invitations-select-v1.sql");
  assert.ok(waveBIdx >= 0 && ip > waveBIdx && creations > ip && invitations > creations);
  assert.match(docs, /Wave A/);
  assert.match(docs, /Wave C/);
  assert.match(docs, /rollback-api-request-guards-v1\.sql/);
  assert.match(docs, /rollback-ip-rate-windows-v1\.sql/);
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
});
