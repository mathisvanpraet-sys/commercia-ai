import assert from "node:assert/strict";
import test from "node:test";
import { planAllows } from "../catalog.ts";
import {
  billingPaymentIssue,
  effectivePlan,
  hasActivePaymentGrace,
} from "./entitlements.ts";
import {
  decideCheckoutSessionCompleted,
  decideInvoicePaid,
  decidePaymentFailedOrPastDue,
  decideSubscriptionDeleted,
  STRIPE_PAYMENT_GRACE_DAYS,
} from "./webhook-logic.ts";

const prices = {
  premium: "price_premium_test",
  pro: "price_pro_test",
  business: "price_business_test",
};

const now = new Date("2026-12-14T16:00:00.000Z");
const inSevenDays = new Date("2026-12-21T15:42:02.000Z");
const expired = new Date("2026-12-13T15:42:02.000Z");

test("A — paiement réussi → activate Premium", () => {
  const decision = decideCheckoutSessionCompleted({
    paymentStatus: "paid",
    status: "complete",
    clientReferenceId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    metadataUserId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    customerId: "cus_a",
    subscriptionId: "sub_a",
    subscriptionStatus: "active",
    priceId: prices.premium,
    prices,
  });
  assert.equal(decision.action, "activate");
  if (decision.action === "activate") {
    assert.equal(decision.plan, "premium");
    assert.equal(decision.stripeStatus, "active");
  }
});

test("B — paiement refusé → mark_past_due, keepPlan", () => {
  const decision = decidePaymentFailedOrPastDue({
    userId: "user_b",
    subscriptionId: "sub_b",
    priceId: prices.premium,
    status: "past_due",
  });
  assert.equal(decision.action, "mark_past_due");
  if (decision.action === "mark_past_due") {
    assert.equal(decision.keepPlan, true);
    assert.equal(decision.stripeStatus, "past_due");
  }
});

test("C — pendant les 7 jours → Premium conservé", () => {
  assert.equal(STRIPE_PAYMENT_GRACE_DAYS, 7);
  const plan = effectivePlan(
    {
      plan: "premium",
      stripeStatus: "past_due",
      graceExpiresAt: inSevenDays.toISOString(),
    },
    now,
  );
  assert.equal(plan, "premium");
  assert.equal(
    hasActivePaymentGrace(
      { stripeStatus: "past_due", graceExpiresAt: inSevenDays.toISOString() },
      now,
    ),
    true,
  );
  assert.equal(
    billingPaymentIssue(
      { plan: "premium", stripeStatus: "past_due", graceExpiresAt: inSevenDays.toISOString() },
      now,
    ),
    true,
  );
  assert.equal(planAllows(plan, "premium"), true);
});

test("D — régularisation avant expiration → activate + grace UI off", () => {
  const decision = decideInvoicePaid({
    billingReason: "subscription_cycle",
    userId: "user_d",
    customerId: "cus_d",
    subscriptionId: "sub_d",
    subscriptionStatus: "active",
    priceId: prices.premium,
    prices,
  });
  assert.equal(decision.action, "activate");
  const plan = effectivePlan(
    { plan: "premium", stripeStatus: "active", graceExpiresAt: null },
    now,
  );
  assert.equal(plan, "premium");
  assert.equal(
    billingPaymentIssue(
      { plan: "premium", stripeStatus: "active", graceExpiresAt: null },
      now,
    ),
    false,
  );
});

test("E — après expiration sans paiement → effective free", () => {
  const plan = effectivePlan(
    {
      plan: "premium",
      stripeStatus: "past_due",
      graceExpiresAt: expired.toISOString(),
    },
    now,
  );
  assert.equal(plan, "free");
  assert.equal(
    hasActivePaymentGrace(
      { stripeStatus: "past_due", graceExpiresAt: expired.toISOString() },
      now,
    ),
    false,
  );
});

test("F — fonctionnalités Premium refusées après expiration", () => {
  const plan = effectivePlan(
    {
      plan: "premium",
      stripeStatus: "past_due",
      graceExpiresAt: expired.toISOString(),
    },
    now,
  );
  assert.equal(planAllows(plan, "premium"), false);
  assert.equal(planAllows(plan, "free"), true);
});

test("G — réactivation après régularisation (active)", () => {
  const paid = decideInvoicePaid({
    billingReason: "subscription_update",
    userId: "user_g",
    customerId: "cus_g",
    subscriptionId: "sub_g",
    subscriptionStatus: "active",
    priceId: prices.premium,
    prices,
  });
  assert.equal(paid.action, "activate");

  const stillPastDue = decideInvoicePaid({
    billingReason: "subscription_cycle",
    userId: "user_g",
    customerId: "cus_g",
    subscriptionId: "sub_g",
    subscriptionStatus: "past_due",
    priceId: prices.premium,
    prices,
  });
  assert.equal(stillPastDue.action, "ignore");

  const after = effectivePlan(
    { plan: "premium", stripeStatus: "active", graceExpiresAt: null },
    now,
  );
  assert.equal(after, "premium");
  assert.equal(planAllows(after, "premium"), true);
});

test("past_due sans date de grâce → fail closed free", () => {
  assert.equal(
    effectivePlan({ plan: "premium", stripeStatus: "past_due", graceExpiresAt: null }, now),
    "free",
  );
});

test("paused → free même si plan colonne encore premium", () => {
  assert.equal(
    effectivePlan({ plan: "premium", stripeStatus: "paused", graceExpiresAt: null }, now),
    "free",
  );
});

test("canceled / incomplete_expired → free (défense en profondeur)", () => {
  assert.equal(
    effectivePlan({ plan: "pro", stripeStatus: "canceled", graceExpiresAt: null }, now),
    "free",
  );
  assert.equal(
    effectivePlan(
      { plan: "business", stripeStatus: "incomplete_expired", graceExpiresAt: null },
      now,
    ),
    "free",
  );
});

test("abo active normal → pas d'avertissement paiement", () => {
  assert.equal(
    billingPaymentIssue(
      { plan: "premium", stripeStatus: "active", graceExpiresAt: null },
      now,
    ),
    false,
  );
});

test("annulation volontaire payment_failed → past_due (pas free immédiat)", () => {
  const decision = decideSubscriptionDeleted({
    userId: "user_x",
    subscriptionId: "sub_x",
    cancellationReason: "payment_failed",
  });
  assert.equal(decision.action, "mark_past_due");
});
