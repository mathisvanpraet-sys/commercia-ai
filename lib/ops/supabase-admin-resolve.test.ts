import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveAdminSupabaseUrl } from "./supabase-admin-resolve.ts";

const PREVIEW = "https://livffvwtlwlyrfqetbwz.supabase.co";
const PROD = "https://syptbvgoahwbhxqotmdr.supabase.co";
const OTHER = "https://abcdefghijklmnop.supabase.co";

describe("resolveAdminSupabaseUrl fail-closed", () => {
  it("allows identical Preview URLs on Preview deploy", () => {
    const r = resolveAdminSupabaseUrl({
      VERCEL_ENV: "preview",
      SUPABASE_URL: PREVIEW,
      NEXT_PUBLIC_SUPABASE_URL: PREVIEW,
    });
    assert.equal(r.ok, true);
    if (r.ok) {
      assert.equal(r.host, "livffvwtlwlyrfqetbwz.supabase.co");
      assert.equal(r.source, "SUPABASE_URL");
      assert.equal(r.deployEnv, "preview");
    }
  });

  it("allows NEXT_PUBLIC fallback when SUPABASE_URL absent on Preview", () => {
    const r = resolveAdminSupabaseUrl({
      VERCEL_ENV: "preview",
      NEXT_PUBLIC_SUPABASE_URL: PREVIEW,
    });
    assert.equal(r.ok, true);
    if (r.ok) {
      assert.equal(r.source, "NEXT_PUBLIC_SUPABASE_URL");
      assert.equal(r.host, "livffvwtlwlyrfqetbwz.supabase.co");
    }
  });

  it("blocks different hosts", () => {
    const r = resolveAdminSupabaseUrl({
      VERCEL_ENV: "preview",
      SUPABASE_URL: PROD,
      NEXT_PUBLIC_SUPABASE_URL: PREVIEW,
    });
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.reason, "hosts_mismatch");
  });

  it("blocks malformed SUPABASE_URL", () => {
    const r = resolveAdminSupabaseUrl({
      VERCEL_ENV: "preview",
      SUPABASE_URL: "not-a-url",
      NEXT_PUBLIC_SUPABASE_URL: PREVIEW,
    });
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.reason, "malformed_url");
  });

  it("blocks Preview deploy targeting Production host", () => {
    const r = resolveAdminSupabaseUrl({
      VERCEL_ENV: "preview",
      SUPABASE_URL: PROD,
      NEXT_PUBLIC_SUPABASE_URL: PROD,
    });
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.reason, "preview_requires_preview_host");
  });

  it("blocks Production deploy targeting Preview host", () => {
    const r = resolveAdminSupabaseUrl({
      VERCEL_ENV: "production",
      SUPABASE_URL: PREVIEW,
      NEXT_PUBLIC_SUPABASE_URL: PREVIEW,
    });
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.reason, "production_requires_prod_host");
  });

  it("allows identical Production URLs on Production deploy", () => {
    const r = resolveAdminSupabaseUrl({
      VERCEL_ENV: "production",
      SUPABASE_URL: PROD,
      NEXT_PUBLIC_SUPABASE_URL: PROD,
    });
    assert.equal(r.ok, true);
    if (r.ok) {
      assert.equal(r.host, "syptbvgoahwbhxqotmdr.supabase.co");
      assert.equal(r.deployEnv, "production");
    }
  });

  it("blocks unsafe fallback on Preview when public host is not Preview", () => {
    const r = resolveAdminSupabaseUrl({
      VERCEL_ENV: "preview",
      NEXT_PUBLIC_SUPABASE_URL: OTHER,
    });
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.reason, "fallback_not_safe");
  });

  it("blocks missing URLs", () => {
    const r = resolveAdminSupabaseUrl({ VERCEL_ENV: "preview" });
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.reason, "missing_url");
  });

  it("blocks http and credentialed URLs as malformed", () => {
    const http = resolveAdminSupabaseUrl({
      VERCEL_ENV: "development",
      SUPABASE_URL: "http://livffvwtlwlyrfqetbwz.supabase.co",
    });
    assert.equal(http.ok, false);

    const creds = resolveAdminSupabaseUrl({
      VERCEL_ENV: "development",
      SUPABASE_URL: "https://user:pass@livffvwtlwlyrfqetbwz.supabase.co",
    });
    assert.equal(creds.ok, false);
  });
});
