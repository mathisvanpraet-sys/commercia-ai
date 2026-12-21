import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { effectivePlan } from "../billing/entitlements.ts";
import { assertToolCallable, TEXT_QUOTAS } from "../billing/plan-access.ts";
import { canOrgRole } from "../org/permissions.ts";
import { isMissingNamedRpc } from "../sql/missing-rpc.ts";

async function read(rel: string) {
  return readFile(new URL(`../../${rel}`, import.meta.url), "utf8");
}

test("prepared creations and invitation SQL stay Preview-only and never target Production writes in comments", async () => {
  for (const rel of [
    "supabase/harden-creations-select-owner-v1.sql",
    "supabase/harden-org-invitations-select-v1.sql",
    "supabase/add-ip-rate-windows-v1.sql",
    "supabase/add-api-request-guards.sql",
  ]) {
    const sql = await read(rel);
    assert.match(sql, /Preview/i);
    assert.match(sql, /livffvwtlwlyrfqetbwz|commercia-ai-preview/);
    assert.match(sql, /NEVER apply on Production/);
    assert.doesNotMatch(sql, /^\s*drop table/im);
    assert.doesNotMatch(sql, /^\s*truncate\s+/im);
  }
  const invitations = await read("supabase/harden-org-invitations-select-v1.sql");
  assert.match(invitations, /NEVER apply on Production/);
  assert.doesNotMatch(
    invitations,
    /grant select \([\s\S]*token_hash[\s\S]*\) on table public\.organization_invitations to authenticated/,
  );
});

test("Wave B live IP limiter is persistent and routes no longer call a memory Map", async () => {
  const limiter = await read("lib/server/ip-rate-limit.ts");
  assert.match(limiter, /claim_ip_rate_limit/);
  assert.match(limiter, /hashIpRateKey/);
  assert.doesNotMatch(limiter, /Not a substitute for edge WAF/);
  const login = await read("app/api/auth/login/route.ts");
  assert.match(login, /enforceIpRateLimit/);
  assert.doesNotMatch(login, /claimIpRateLimit\(/);
  const guard = await read("lib/server/request-guard.ts");
  assert.match(guard, /rpc_missing_fail_closed/);
  assert.doesNotMatch(guard, /rpc_missing_fallback_memory/);
});

test("record_generation fallback never retries organization selection failures", async () => {
  const helper = await read("lib/server/record-generation-call.ts");
  assert.match(helper, /organization selection required/);
  const generate = await read("app/api/generate/route.ts");
  assert.match(generate, /callRecordRpc/);
});

test("feedback missing-store detection requires a named RPC or table", () => {
  assert.equal(
    isMissingNamedRpc({ code: "PGRST205", message: "Could not find the table in the schema cache" }, "submit_tester_feedback"),
    false,
  );
});

test("plan journeys keep Free/Premium/Pro/Business gates and frozen quotas", () => {
  assert.equal(assertToolCallable("free", "instagram").ok, true);
  assert.equal(assertToolCallable("free", "promotions").ok, false);
  assert.equal(assertToolCallable("premium", "visuels").ok, true);
  assert.equal(assertToolCallable("premium", "calendrier").ok, false);
  assert.equal(assertToolCallable("pro", "calendrier").ok, true);
  const videos = assertToolCallable("pro", "videos");
  assert.equal(videos.ok, false);
  if (!videos.ok) assert.equal(videos.reason, "not_operational");
  const shopify = assertToolCallable("business", "shopify");
  assert.equal(shopify.ok, false);
  if (!shopify.ok) assert.equal(shopify.reason, "not_operational");
  assert.equal(TEXT_QUOTAS.free, 5);
  assert.equal(TEXT_QUOTAS.premium, 80);
  assert.equal(TEXT_QUOTAS.pro, 300);
  assert.equal(TEXT_QUOTAS.business, 1000);
});

test("incomplete subscriptions and viewer role stay fail-closed", () => {
  assert.equal(
    effectivePlan({ plan: "business", stripeStatus: "incomplete", graceExpiresAt: null }),
    "free",
  );
  assert.equal(canOrgRole("viewer", "content.generate"), false);
  assert.equal(canOrgRole("editor", "content.generate"), true);
});

test("simulated video and Shopify stay labeled unavailable on public tarifs", async () => {
  const tarifs = await read("app/tarifs/page.tsx");
  assert.match(tarifs, /Vidéos IA et Shopify restent indisponibles/);
  assert.match(tarifs, /\["Vidéos IA générées", "Non", "Non", "Indisponible", "Indisponible"\]/);
  assert.match(tarifs, /\["Shopify \(connexion\)", "Non", "Non", "Non", "Indisponible"\]/);
  assert.doesNotMatch(tarifs, /\["Vidéos IA générées", "Non", "Non", "Oui"/);
});
