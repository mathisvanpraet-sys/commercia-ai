import assert from "node:assert/strict";
import test from "node:test";
import { readStripeMode } from "../billing/prices.ts";
import { auditStripeEnv } from "./stripe-env-audit.ts";

test("Preview forces STRIPE_MODE=test even if configured live", () => {
  assert.equal(readStripeMode("live", "preview"), "test");
  assert.equal(readStripeMode("live", "production"), "live");
  assert.equal(readStripeMode(undefined, undefined), "test");
});

test("audit flags Preview sk_live without exposing key material", () => {
  const audit = auditStripeEnv({
    VERCEL_ENV: "preview",
    STRIPE_MODE: "test",
    STRIPE_SECRET_KEY: "sk_live_REDACTED_ONLY_PREFIX_MATTERS",
    STRIPE_WEBHOOK_SECRET: "whsec_REDACTED",
    STRIPE_PRICE_PREMIUM: "price_prem",
    STRIPE_PRICE_PRO: "price_pro",
    STRIPE_PRICE_BUSINESS: "price_biz",
  });
  assert.equal(audit.secretKind, "sk_live");
  assert.equal(audit.clientReady, false);
  assert.equal(audit.risk, "preview_has_live_secret");
  assert.equal(audit.previewSafeForTestCheckout, false);
  assert.equal(audit.stripeModeEffective, "test");
  const dumped = JSON.stringify(audit);
  assert.doesNotMatch(dumped, /sk_live_REDACTED/);
  assert.doesNotMatch(dumped, /whsec_REDACTED/);
});

test("audit ok_test when Preview has sk_test and complete prices", () => {
  const audit = auditStripeEnv({
    VERCEL_ENV: "preview",
    STRIPE_MODE: "test",
    STRIPE_SECRET_KEY: "sk_test_REDACTED_ONLY_PREFIX_MATTERS",
    STRIPE_WEBHOOK_SECRET: "whsec_REDACTED",
    STRIPE_PRICE_PREMIUM: "price_prem",
    STRIPE_PRICE_PRO: "price_pro",
    STRIPE_PRICE_BUSINESS: "price_biz",
  });
  assert.equal(audit.secretKind, "sk_test");
  assert.equal(audit.clientReady, true);
  assert.equal(audit.risk, "ok_test");
  assert.equal(audit.previewSafeForTestCheckout, true);
});
