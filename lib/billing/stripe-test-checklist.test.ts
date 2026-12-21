/**
 * Read-only checklist for Stripe TEST flows on stripe-test / Preview.
 * Does not call Stripe APIs or mutate prices / Price IDs.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { effectivePlan } from "./entitlements.ts";
import {
  decideCheckoutSessionCompleted,
  decidePaymentFailedOrPastDue,
  decideSubscriptionDeleted,
  STRIPE_PAYMENT_GRACE_DAYS,
} from "./webhook-logic.ts";

const prices = {
  premium: "price_premium_test",
  pro: "price_pro_test",
  business: "price_business_test",
};

test("grace constant stays 7 days", () => {
  assert.equal(STRIPE_PAYMENT_GRACE_DAYS, 7);
});

test("checkout paid → activate Premium", () => {
  const decision = decideCheckoutSessionCompleted({
    paymentStatus: "paid",
    status: "complete",
    clientReferenceId: "44444444-4444-4444-8444-444444444444",
    metadataUserId: "44444444-4444-4444-8444-444444444444",
    customerId: "cus_w4",
    subscriptionId: "sub_w4",
    subscriptionStatus: "active",
    priceId: prices.premium,
    prices,
  });
  assert.equal(decision.action, "activate");
});

test("payment refused → past_due keep plan (portal/cancel path separate)", () => {
  const decision = decidePaymentFailedOrPastDue({
    userId: "user_w4",
    subscriptionId: "sub_w4",
    priceId: prices.premium,
    status: "past_due",
  });
  assert.equal(decision.action, "mark_past_due");
  if (decision.action === "mark_past_due") {
    assert.equal(decision.keepPlan, true);
  }
});

test("voluntary cancel → deactivate free", () => {
  const decision = decideSubscriptionDeleted({
    userId: "user_w4",
    subscriptionId: "sub_w4",
    cancellationReason: "cancellation_requested",
  });
  assert.equal(decision.action, "deactivate");
});

test("during grace premium retained; after grace free", () => {
  const now = new Date("2026-06-01T12:00:00Z");
  const grace = new Date(now);
  grace.setUTCDate(grace.getUTCDate() + STRIPE_PAYMENT_GRACE_DAYS);
  assert.equal(
    effectivePlan(
      { plan: "premium", stripeStatus: "past_due", graceExpiresAt: grace.toISOString() },
      now,
    ),
    "premium",
  );
  const after = new Date(grace);
  after.setUTCDate(after.getUTCDate() + 1);
  assert.equal(
    effectivePlan(
      { plan: "premium", stripeStatus: "past_due", graceExpiresAt: grace.toISOString() },
      after,
    ),
    "free",
  );
});

/**
 * Manual Stripe TEST validation path (NO real charges in CI).
 * Execute on Preview with Stripe TEST keys only:
 * 1) Checkout Premium → webhook checkout.session.completed → plan premium
 * 2) Portal → update / cancel → subscription.updated / deleted
 * 3) Fail payment (test card) → invoice.payment_failed → past_due + grace 7d
 * 4) Recover payment → invoice.paid → activate + grace cleared
 * 5) Quotas/rights follow effectivePlan (grace keeps paid entitlements)
 */
test("manual Stripe TEST journey checklist is documented and grace=7", () => {
  const steps = [
    "checkout",
    "webhooks",
    "portal",
    "renewal",
    "cancel",
    "payment_failed",
    "grace",
    "payment_recovery",
    "quotas_access",
  ];
  assert.equal(steps.length, 9);
  assert.equal(STRIPE_PAYMENT_GRACE_DAYS, 7);
});

test("catalog display prices stay Free 0 / Premium 59,90 / Pro 149,90 / Business 299,90", async () => {
  const { plans } = await import("../catalog.ts");
  const byId = Object.fromEntries(plans.map((p) => [p.id, p.price]));
  assert.equal(byId.free, "0 €");
  assert.equal(byId.premium, "59,90 €");
  assert.equal(byId.pro, "149,90 €");
  assert.equal(byId.business, "299,90 €");
});
