import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  assertAllowedPreviewDeployUrl,
  EXPECTED_PREVIEW_DEPLOY_HOST,
  FORBIDDEN_PROD_SUPABASE_HOST,
} from "./preview-deploy-url.ts";

const ALLOWED = `https://${EXPECTED_PREVIEW_DEPLOY_HOST}`;

describe("assertAllowedPreviewDeployUrl", () => {
  it("allows the exact stripe-test Preview host", () => {
    const r = assertAllowedPreviewDeployUrl(ALLOWED);
    assert.equal(r.ok, true);
    if (r.ok) {
      assert.equal(r.host, EXPECTED_PREVIEW_DEPLOY_HOST);
      assert.equal(r.origin, ALLOWED);
    }
  });

  it("allows trailing slash then normalizes origin", () => {
    const r = assertAllowedPreviewDeployUrl(`${ALLOWED}/`);
    assert.equal(r.ok, true);
    if (r.ok) assert.equal(r.origin, ALLOWED);
  });

  it("rejects empty and malformed URLs", () => {
    assert.equal(assertAllowedPreviewDeployUrl("").ok, false);
    assert.equal(assertAllowedPreviewDeployUrl("not-a-url").ok, false);
    assert.equal(assertAllowedPreviewDeployUrl("http://example.com").ok, false);
  });

  it("rejects other Vercel or unknown hosts", () => {
    const r = assertAllowedPreviewDeployUrl("https://commercia-ai.vercel.app");
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.reason, "host_mismatch");
  });

  it("rejects Production Supabase host anywhere in the URL", () => {
    const r = assertAllowedPreviewDeployUrl(`https://${FORBIDDEN_PROD_SUPABASE_HOST}`);
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.reason, "prod_supabase_forbidden");

    const sneak = assertAllowedPreviewDeployUrl(
      `${ALLOWED}/?ref=https://${FORBIDDEN_PROD_SUPABASE_HOST}`,
    );
    assert.equal(sneak.ok, false);
    if (!sneak.ok) assert.equal(sneak.reason, "prod_supabase_forbidden");
  });

  it("rejects credentialed URLs", () => {
    const r = assertAllowedPreviewDeployUrl(`https://user:pass@${EXPECTED_PREVIEW_DEPLOY_HOST}`);
    assert.equal(r.ok, false);
  });
});
