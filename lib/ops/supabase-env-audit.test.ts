import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { auditSupabaseEnv } from "./supabase-env-audit.ts";

const PREVIEW = "https://livffvwtlwlyrfqetbwz.supabase.co";
const PROD = "https://syptbvgoahwbhxqotmdr.supabase.co";
const KEY = "k".repeat(40);

describe("supabase env audit", () => {
  it("reports Preview match when both URLs share Preview host", () => {
    const audit = auditSupabaseEnv({
      VERCEL_ENV: "preview",
      NEXT_PUBLIC_SUPABASE_URL: PREVIEW,
      SUPABASE_URL: PREVIEW,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: KEY,
      SUPABASE_SERVICE_ROLE_KEY: KEY,
    });
    assert.equal(audit.hostsMatch, true);
    assert.equal(audit.adminClientAllowed, true);
    assert.equal(audit.nextPublicIsPreview, true);
    assert.equal(audit.adminWouldUsePreview, true);
    assert.equal(audit.adminSource, "SUPABASE_URL");
    assert.equal(audit.risk, "ok");
    assert.equal(audit.deployEnv, "preview");
  });

  it("detects host mismatch and blocks admin without exposing keys", () => {
    const audit = auditSupabaseEnv({
      VERCEL_ENV: "preview",
      NEXT_PUBLIC_SUPABASE_URL: PREVIEW,
      SUPABASE_URL: PROD,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: KEY,
      SUPABASE_SERVICE_ROLE_KEY: KEY,
    });
    assert.equal(audit.hostsMatch, false);
    assert.equal(audit.adminClientAllowed, false);
    assert.equal(audit.adminBlockedReason, "hosts_mismatch");
    assert.equal(audit.risk, "hosts_mismatch");
    const json = JSON.stringify(audit);
    assert.equal(json.includes(KEY), false);
  });

  it("accepts NEXT_PUBLIC fallback when SUPABASE_URL omitted on Preview", () => {
    const audit = auditSupabaseEnv({
      VERCEL_ENV: "preview",
      NEXT_PUBLIC_SUPABASE_URL: PREVIEW,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: KEY,
      SUPABASE_SERVICE_ROLE_KEY: KEY,
    });
    assert.equal(audit.supabaseUrlPresent, false);
    assert.equal(audit.adminClientAllowed, true);
    assert.equal(audit.adminSource, "NEXT_PUBLIC_SUPABASE_URL");
    assert.equal(audit.adminWouldUsePreview, true);
    assert.equal(audit.risk, "ok_fallback_public");
  });

  it("marks Production deploy targeting Preview as blocked", () => {
    const audit = auditSupabaseEnv({
      VERCEL_ENV: "production",
      NEXT_PUBLIC_SUPABASE_URL: PREVIEW,
      SUPABASE_URL: PREVIEW,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: KEY,
      SUPABASE_SERVICE_ROLE_KEY: KEY,
    });
    assert.equal(audit.adminClientAllowed, false);
    assert.equal(audit.adminWouldUsePreview, false);
    assert.ok(audit.adminBlockedReason);
  });

  it("allows Production host pair on Production deploy", () => {
    const audit = auditSupabaseEnv({
      VERCEL_ENV: "production",
      NEXT_PUBLIC_SUPABASE_URL: PROD,
      SUPABASE_URL: PROD,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: KEY,
      SUPABASE_SERVICE_ROLE_KEY: KEY,
    });
    assert.equal(audit.adminClientAllowed, true);
    assert.equal(audit.adminWouldUseProd, true);
    assert.equal(audit.deployEnv, "production");
  });
});
