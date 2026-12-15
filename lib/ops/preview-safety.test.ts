import assert from "node:assert/strict";
import test from "node:test";
import {
  assertSafeForPreviewWrites,
  bypassPresence,
  isKnownPreviewSupabaseUrl,
  isKnownProdSupabaseUrl,
  previewRequestHeaders,
} from "./preview-safety.ts";
import { listE2ECaseIds, PREVIEW_E2E_CASES } from "./preview-e2e-cases.ts";

test("Prod Supabase host is refused for local writes", () => {
  assert.equal(isKnownProdSupabaseUrl("https://syptbvgoahwbhxqotmdr.supabase.co"), true);
  const gate = assertSafeForPreviewWrites({
    supabaseUrl: "https://syptbvgoahwbhxqotmdr.supabase.co",
  });
  assert.equal(gate.ok, false);
});

test("Preview Supabase host is accepted", () => {
  assert.equal(isKnownPreviewSupabaseUrl("https://livffvwtlwlyrfqetbwz.supabase.co"), true);
  const gate = assertSafeForPreviewWrites({
    supabaseUrl: "https://livffvwtlwlyrfqetbwz.supabase.co",
  });
  assert.equal(gate.ok, true);
});

test("bypass header is set without exposing secret in presence helper", () => {
  assert.equal(bypassPresence(undefined), "absent");
  assert.equal(bypassPresence("  secret-value  "), "present");
  const headers = previewRequestHeaders("secret-value") as Record<string, string>;
  assert.equal(headers["x-vercel-protection-bypass"], "secret-value");
  assert.equal(headers["x-vercel-set-bypass-cookie"], "true");
});

test("E2E checklist covers required commercialization gates", () => {
  const ids = listE2ECaseIds();
  for (const required of [
    "register_login",
    "image_generate",
    "quota_debit",
    "storage_private",
    "stripe_checkout",
    "stripe_portal",
    "stripe_cancel",
    "stripe_webhook_grace",
    "account_delete",
    "org_roles_invites",
    "org_isolation",
    "org_establishments_campaigns",
  ]) {
    assert.ok(ids.includes(required as (typeof ids)[number]), required);
  }
  assert.ok(PREVIEW_E2E_CASES.every((item) => item.procedure.length > 0 && item.expected.length > 0));
});
