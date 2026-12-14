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
    clientReferenceId: "user_w4",
    metadataUserId: "user_w4",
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
