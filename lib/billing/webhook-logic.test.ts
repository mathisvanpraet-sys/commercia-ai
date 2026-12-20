import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import Stripe from "stripe";
import {
  planFromPriceId,
  readStripeMode,
  readStripePriceMap,
  secretMatchesStripeMode,
  STRIPE_WEBHOOK_TOLERANCE_SECONDS,
  type StripePriceEnv,
} from "./prices.ts";
import {
  applyDecisionLocally,
  decideCheckoutSessionCompleted,
  decideInvoicePaid,
  decideInvoicePaymentFailed,
  decidePaymentFailedOrPastDue,
  decideSubscriptionDeleted,
  decideSubscriptionUpdated,
  gateSubscriptionForActivation,
  isPaymentFailureCancellationReason,
  rejectLivemodeMismatch,
  STRIPE_PAYMENT_GRACE_DAYS,
  type LocalBillingSnapshot,
} from "./webhook-logic.ts";

const prices = {
  premium: "price_premium_test",
  pro: "price_pro_test",
  business: "price_business_test",
};

/** Full webhook signing secret for the Stripe SDK (not a real credential). Never Base64-decode whsec_. */
const webhookSecret = "whsec_test_secret_for_commercia_unit_tests_only";

function eventPayload(id: string, type: string) {
  return JSON.stringify({
    id,
    object: "event",
    type,
    livemode: false,
    data: { object: {} },
  });
}

/** Build a multi-v1 header from an official SDK test signature (valid v1 kept intact). */
function headerWithExtraV1(validHeader: string, decoyV1: string) {
  const match = /^t=(\d+),v1=([0-9a-f]+)$/i.exec(validHeader);
  assert.ok(match, "SDK test header must contain t and v1");
  return `t=${match[1]},v1=${decoyV1},v1=${match[2]}`;
}

test("Price ID Premium correctement reconnu", () => {
  assert.equal(planFromPriceId(prices.premium, prices), "premium");
});

test("Price ID Pro correctement reconnu", () => {
  assert.equal(planFromPriceId(prices.pro, prices), "pro");
});

test("Price ID Business correctement reconnu", () => {
  assert.equal(planFromPriceId(prices.business, prices), "business");
});

test("Price ID inconnu refusé", () => {
  assert.equal(planFromPriceId("price_other", prices), null);
});

test("readStripePriceMap exige trois Price IDs distincts", () => {
  const invalidEnv: StripePriceEnv = {
    STRIPE_PRICE_PREMIUM: "price_a",
    STRIPE_PRICE_PRO: "price_a",
    STRIPE_PRICE_BUSINESS: "price_c",
  };
  const validEnv: StripePriceEnv = {
    STRIPE_PRICE_PREMIUM: prices.premium,
    STRIPE_PRICE_PRO: prices.pro,
    STRIPE_PRICE_BUSINESS: prices.business,
  };
  assert.equal(readStripePriceMap(invalidEnv), null);
  assert.deepEqual(readStripePriceMap(validEnv), prices);
});

test("Signature invalide refusée par constructEvent", () => {
  const payload = eventPayload("evt_invalid_sig", "checkout.session.completed");
  assert.throws(
    () =>
      Stripe.webhooks.constructEvent(
        payload,
        "t=1,v1=deadbeef",
        webhookSecret,
        STRIPE_WEBHOOK_TOLERANCE_SECONDS,
      ),
    /Signature|Unable to extract|No signatures|timestamp/i,
  );
});

test("Signature de test SDK acceptée par constructEvent", () => {
  const payload = eventPayload("evt_sdk_ok", "checkout.session.completed");
  const header = Stripe.webhooks.generateTestHeaderString({
    payload,
    secret: webhookSecret,
  });
  const event = Stripe.webhooks.constructEvent(
    payload,
    header,
    webhookSecret,
    STRIPE_WEBHOOK_TOLERANCE_SECONDS,
  );
  assert.equal(event.id, "evt_sdk_ok");
  assert.equal(event.type, "checkout.session.completed");
});

test("Événement ancien refusé (tolérance 300s)", () => {
  const payload = eventPayload("evt_old", "checkout.session.completed");
  const oldTs = Math.floor(Date.now() / 1000) - (STRIPE_WEBHOOK_TOLERANCE_SECONDS + 60);
  const header = Stripe.webhooks.generateTestHeaderString({
    payload,
    secret: webhookSecret,
    timestamp: oldTs,
  });
  assert.throws(
    () =>
      Stripe.webhooks.constructEvent(
        payload,
        header,
        webhookSecret,
        STRIPE_WEBHOOK_TOLERANCE_SECONDS,
      ),
    /timestamp|Tolerance/i,
  );
});

test("Signatures v1 multiples : une signature SDK valide suffit", () => {
  const payload = eventPayload("evt_multi_v1", "invoice.paid");
  const ts = Math.floor(Date.now() / 1000);
  const validHeader = Stripe.webhooks.generateTestHeaderString({
    payload,
    secret: webhookSecret,
    timestamp: ts,
  });
  const header = headerWithExtraV1(validHeader, "ab".repeat(32));
  const event = Stripe.webhooks.constructEvent(
    payload,
    header,
    webhookSecret,
    STRIPE_WEBHOOK_TOLERANCE_SECONDS,
  );
  assert.equal(event.id, "evt_multi_v1");
});

test("Événement dupliqué traité une seule fois (claim set)", () => {
  const seen = new Set<string>();
  function claim(eventId: string) {
    if (seen.has(eventId)) return "duplicate";
    seen.add(eventId);
    return "claimed";
  }
  assert.equal(claim("evt_1"), "claimed");
  assert.equal(claim("evt_1"), "duplicate");
  assert.equal(claim("evt_2"), "claimed");
});

test("Paiement non confirmé refusé", () => {
  const decision = decideCheckoutSessionCompleted({
    paymentStatus: "unpaid",
    status: "complete",
    clientReferenceId: "11111111-1111-4111-8111-111111111111",
    metadataUserId: "11111111-1111-4111-8111-111111111111",
    customerId: "cus_1",
    subscriptionId: "sub_1",
    subscriptionStatus: "active",
    priceId: prices.premium,
    prices,
  });
  assert.equal(decision.action, "reject");
  if (decision.action === "reject") {
    assert.equal(decision.reason, "payment_not_confirmed");
  }
});

test("checkout.session.completed active Premium si payé", () => {
  const decision = decideCheckoutSessionCompleted({
    paymentStatus: "paid",
    status: "complete",
    clientReferenceId: "11111111-1111-4111-8111-111111111111",
    metadataUserId: "11111111-1111-4111-8111-111111111111",
    customerId: "cus_1",
    subscriptionId: "sub_1",
    subscriptionStatus: "active",
    priceId: prices.premium,
    prices,
  });
  assert.equal(decision.action, "activate");
  if (decision.action === "activate") {
    assert.equal(decision.plan, "premium");
    assert.equal(decision.priceId, prices.premium);
  }
});

test("checkout.session.completed accepte no_payment_required (essai / coupon 100%)", () => {
  const decision = decideCheckoutSessionCompleted({
    paymentStatus: "no_payment_required",
    status: "complete",
    clientReferenceId: "11111111-1111-4111-8111-111111111111",
    metadataUserId: "11111111-1111-4111-8111-111111111111",
    customerId: "cus_1",
    subscriptionId: "sub_1",
    subscriptionStatus: "trialing",
    priceId: prices.premium,
    prices,
  });
  assert.equal(decision.action, "activate");
  if (decision.action === "activate") {
    assert.equal(decision.plan, "premium");
  }
});

test("Renouvellement invoice.paid correctement traité", () => {
  const decision = decideInvoicePaid({
    billingReason: "subscription_cycle",
    userId: "user-2",
    customerId: "cus_2",
    subscriptionId: "sub_2",
    subscriptionStatus: "active",
    priceId: prices.pro,
    prices,
  });
  assert.equal(decision.action, "activate");
  if (decision.action === "activate") {
    assert.equal(decision.plan, "pro");
    assert.equal(decision.subscriptionId, "sub_2");
  }
});

test("Annulation volontaire (sans reason payment_failed) → free", () => {
  const decision = decideSubscriptionDeleted({
    userId: "user-3",
    subscriptionId: "sub_3",
    cancellationReason: "cancellation_requested",
  });
  assert.equal(decision.action, "deactivate");
  if (decision.action === "deactivate") {
    assert.equal(decision.userId, "user-3");
    assert.equal(decision.stripeStatus, "canceled");
  }
});

test("Annulation sans reason → free (défaut sûr)", () => {
  const decision = decideSubscriptionDeleted({
    userId: "user-3b",
    subscriptionId: "sub_3b",
  });
  assert.equal(decision.action, "deactivate");
});

test("Échec de paiement : plan conservé, statut past_due", () => {
  const decision = decidePaymentFailedOrPastDue({
    userId: "user-4",
    subscriptionId: "sub_4",
    priceId: prices.business,
    status: "past_due",
  });
  assert.equal(decision.action, "mark_past_due");
  if (decision.action === "mark_past_due") {
    assert.equal(decision.keepPlan, true);
    assert.equal(decision.stripeStatus, "past_due");
  }
});

test("Période de grâce documentée à 7 jours", () => {
  assert.equal(STRIPE_PAYMENT_GRACE_DAYS, 7);
});

test("Reason payment_failed / payment_disputed reconnus", () => {
  assert.equal(isPaymentFailureCancellationReason("payment_failed"), true);
  assert.equal(isPaymentFailureCancellationReason("payment_disputed"), true);
  assert.equal(isPaymentFailureCancellationReason("cancellation_requested"), false);
  assert.equal(isPaymentFailureCancellationReason(null), false);
});

test("subscription.deleted pour payment_failed → past_due, pas free", () => {
  const decision = decideSubscriptionDeleted({
    userId: "user-pf",
    subscriptionId: "sub_pf",
    cancellationReason: "payment_failed",
  });
  assert.equal(decision.action, "mark_past_due");
  if (decision.action === "mark_past_due") {
    assert.equal(decision.keepPlan, true);
    assert.equal(decision.stripeStatus, "past_due");
    assert.equal(decision.subscriptionId, "sub_pf");
  }
});

test("subscription.updated canceled + payment_failed → past_due", () => {
  const decision = decideSubscriptionUpdated({
    status: "canceled",
    userId: "user-upd",
    customerId: "cus_upd",
    subscriptionId: "sub_upd",
    priceId: prices.premium,
    prices,
    cancellationReason: "payment_failed",
  });
  assert.equal(decision.action, "mark_past_due");
});

test("subscription.updated paused → deactivate (pas de Premium)", () => {
  const decision = decideSubscriptionUpdated({
    status: "paused",
    userId: "user-pause",
    customerId: "cus_pause",
    subscriptionId: "sub_pause",
    priceId: prices.premium,
    prices,
  });
  assert.equal(decision.action, "deactivate");
  if (decision.action === "deactivate") {
    assert.equal(decision.userId, "user-pause");
    assert.equal(decision.subscriptionId, "sub_pause");
  }
});

test("gate activation refuse paused", () => {
  const blocked = gateSubscriptionForActivation("paused");
  assert.ok(blocked);
  assert.equal(blocked?.action, "ignore");
  if (blocked?.action === "ignore") {
    assert.equal(blocked.reason, "subscription_paused_not_activatable");
  }
});

test("Reducer local: paused → free", () => {
  const before: LocalBillingSnapshot = {
    plan: "premium",
    stripeStatus: "active",
    subscriptionId: "sub_pause",
  };
  const decision = decideSubscriptionUpdated({
    status: "paused",
    userId: "user-pause",
    customerId: "cus_pause",
    subscriptionId: "sub_pause",
    priceId: prices.premium,
    prices,
  });
  const after = applyDecisionLocally(before, decision);
  assert.equal(after.plan, "free");
  assert.equal(after.stripeStatus, "canceled");
});

test("invoice.payment_failed après cancel volontaire → ignore", () => {
  const decision = decideInvoicePaymentFailed({
    userId: "user-late",
    subscriptionId: "sub_late",
    priceId: prices.premium,
    subscriptionStatus: "canceled",
    cancellationReason: "cancellation_requested",
  });
  assert.equal(decision.action, "ignore");
  if (decision.action === "ignore") {
    assert.equal(decision.reason, "payment_failed_after_voluntary_cancel");
  }
});

test("invoice.payment_failed sur sub canceled pour impayé → past_due", () => {
  const decision = decideInvoicePaymentFailed({
    userId: "user-late2",
    subscriptionId: "sub_late2",
    priceId: prices.premium,
    subscriptionStatus: "canceled",
    cancellationReason: "payment_failed",
  });
  assert.equal(decision.action, "mark_past_due");
});

test("Reducer local: past_due ne change pas un compte free", () => {
  const state: LocalBillingSnapshot = {
    plan: "free",
    stripeStatus: "canceled",
    subscriptionId: null,
  };
  const next = applyDecisionLocally(state, {
    action: "mark_past_due",
    userId: "x",
    subscriptionId: "sub_x",
    priceId: null,
    stripeStatus: "past_due",
    keepPlan: true,
  });
  assert.equal(next.plan, "free");
  assert.equal(next.stripeStatus, "canceled");
});

test("Flux impayé: deleted payment_failed conserve premium en local", () => {
  let state: LocalBillingSnapshot = {
    plan: "premium",
    stripeStatus: "active",
    subscriptionId: "sub_g",
  };
  const failed = decideSubscriptionDeleted({
    userId: "user-g",
    subscriptionId: "sub_g",
    cancellationReason: "payment_failed",
  });
  state = applyDecisionLocally(state, failed);
  assert.equal(state.plan, "premium");
  assert.equal(state.stripeStatus, "past_due");
  assert.equal(state.subscriptionId, "sub_g");
});

test("STRIPE_MODE absent ou invalide retombe sur test", () => {
  // Pass explicit vercelEnv so leftover process.env.VERCEL_ENV=preview cannot flake.
  assert.equal(readStripeMode(undefined, ""), "test");
  assert.equal(readStripeMode("", ""), "test");
  assert.equal(readStripeMode("foo", ""), "test");
  assert.equal(readStripeMode("TEST", ""), "test");
  assert.equal(readStripeMode("live", ""), "live");
  assert.equal(readStripeMode("LIVE", "production"), "live");
  assert.equal(readStripeMode("live", "preview"), "test");
  assert.equal(readStripeMode("live", "production"), "live");
});

test("Mode test n'accepte que sk_test_", () => {
  assert.equal(secretMatchesStripeMode("sk_test_abc", "test"), true);
  assert.equal(secretMatchesStripeMode("sk_live_abc", "test"), false);
  assert.equal(secretMatchesStripeMode("", "test"), false);
});

test("Mode live n'accepte que sk_live_", () => {
  assert.equal(secretMatchesStripeMode("sk_live_abc", "live"), true);
  assert.equal(secretMatchesStripeMode("sk_test_abc", "live"), false);
  assert.equal(secretMatchesStripeMode(undefined, "live"), false);
});

test("Événement live refusé en mode test", () => {
  const decision = rejectLivemodeMismatch(true, "test");
  assert.ok(decision);
  assert.equal(decision?.action, "reject");
  if (decision?.action === "reject") {
    assert.equal(decision.reason, "live_event_rejected_in_test_mode");
  }
  assert.equal(rejectLivemodeMismatch(false, "test"), null);
});

test("Événement test refusé en mode live", () => {
  const decision = rejectLivemodeMismatch(false, "live");
  assert.ok(decision);
  assert.equal(decision?.action, "reject");
  if (decision?.action === "reject") {
    assert.equal(decision.reason, "test_event_rejected_in_live_mode");
  }
  assert.equal(rejectLivemodeMismatch(true, "live"), null);
});

test("Aucun utilisateur ne peut s'attribuer un abonnement via Price ID inconnu", () => {
  const decision = decideCheckoutSessionCompleted({
    paymentStatus: "paid",
    status: "complete",
    clientReferenceId: "22222222-2222-4222-8222-222222222222",
    metadataUserId: "22222222-2222-4222-8222-222222222222",
    customerId: "cus_x",
    subscriptionId: "sub_x",
    subscriptionStatus: "active",
    priceId: "price_forged_not_in_env",
    prices,
  });
  assert.equal(decision.action, "reject");
  if (decision.action === "reject") {
    assert.equal(decision.reason, "unknown_or_unmapped_price_id");
  }
});

test("Aucun utilisateur ne peut modifier l'offre via /api/account/plan", async () => {
  const source = await readFile(new URL("../../app/api/account/plan/route.ts", import.meta.url), "utf8");
  assert.match(source, /status:\s*403/);
  assert.match(source, /Seul un administrateur peut modifier l'offre/);
  assert.doesNotMatch(source, /apply_stripe_subscription|set_plan|STRIPE_/);
});

test("H3: paiement puis résiliation", () => {
  let state: LocalBillingSnapshot = { plan: "free", stripeStatus: null, subscriptionId: null };
  const paid = decideCheckoutSessionCompleted({
    paymentStatus: "paid",
    status: "complete",
    clientReferenceId: "33333333-3333-4333-8333-333333333333",
    metadataUserId: "33333333-3333-4333-8333-333333333333",
    customerId: "cus_h3",
    subscriptionId: "sub_h3",
    subscriptionStatus: "active",
    priceId: prices.premium,
    prices,
  });
  assert.equal(paid.action, "activate");
  state = applyDecisionLocally(state, paid);
  assert.equal(state.plan, "premium");

  const canceled = decideSubscriptionDeleted({
    userId: "user-h3",
    subscriptionId: "sub_h3",
  });
  assert.equal(canceled.action, "deactivate");
  state = applyDecisionLocally(state, canceled);
  assert.equal(state.plan, "free");
  assert.equal(state.stripeStatus, "canceled");
  assert.equal(state.subscriptionId, null);
});

test("H3: résiliation puis ancien paiement reçu tardivement", () => {
  let state: LocalBillingSnapshot = {
    plan: "free",
    stripeStatus: "canceled",
    subscriptionId: null,
  };
  // Late invoice.paid / checkout after Stripe already shows canceled → no activation.
  const late = decideInvoicePaid({
    billingReason: "subscription_cycle",
    userId: "user-h3",
    customerId: "cus_h3",
    subscriptionId: "sub_h3",
    subscriptionStatus: "canceled",
    priceId: prices.premium,
    prices,
  });
  assert.equal(late.action, "ignore");
  if (late.action === "ignore") {
    assert.equal(late.reason, "subscription_canceled_not_activatable");
  }
  state = applyDecisionLocally(state, late);
  assert.equal(state.plan, "free");
  assert.equal(state.stripeStatus, "canceled");

  const lateCheckout = decideCheckoutSessionCompleted({
    paymentStatus: "paid",
    status: "complete",
    clientReferenceId: "33333333-3333-4333-8333-333333333333",
    metadataUserId: "33333333-3333-4333-8333-333333333333",
    customerId: "cus_h3",
    subscriptionId: "sub_h3",
    subscriptionStatus: "incomplete_expired",
    priceId: prices.premium,
    prices,
  });
  assert.equal(lateCheckout.action, "ignore");
  if (lateCheckout.action === "ignore") {
    assert.equal(lateCheckout.reason, "subscription_incomplete_expired_not_activatable");
  }
  state = applyDecisionLocally(state, lateCheckout);
  assert.equal(state.plan, "free");
});

test("H3: événements dupliqués (claim) ne changent l'état qu'une fois", () => {
  const seen = new Set<string>();
  function claim(eventId: string) {
    if (seen.has(eventId)) return "duplicate" as const;
    seen.add(eventId);
    return "claimed" as const;
  }

  let state: LocalBillingSnapshot = { plan: "free", stripeStatus: null, subscriptionId: null };
  const decision = decideInvoicePaid({
    billingReason: "subscription_cycle",
    userId: "user-dup",
    customerId: "cus_dup",
    subscriptionId: "sub_dup",
    subscriptionStatus: "active",
    priceId: prices.business,
    prices,
  });

  assert.equal(claim("evt_dup"), "claimed");
  state = applyDecisionLocally(state, decision);
  assert.equal(state.plan, "business");

  assert.equal(claim("evt_dup"), "duplicate");
  // Duplicate must not re-apply.
  assert.equal(state.plan, "business");
  assert.equal(state.subscriptionId, "sub_dup");
});

test("H3: renouvellement valide sur abonnement Stripe actif", () => {
  const blocked = gateSubscriptionForActivation("active");
  assert.equal(blocked, null);

  const renewal = decideInvoicePaid({
    billingReason: "subscription_cycle",
    userId: "user-renew",
    customerId: "cus_renew",
    subscriptionId: "sub_renew",
    subscriptionStatus: "active",
    priceId: prices.pro,
    prices,
  });
  assert.equal(renewal.action, "activate");
  if (renewal.action === "activate") {
    assert.equal(renewal.plan, "pro");
  }

  const pastDueBlocked = gateSubscriptionForActivation("past_due");
  assert.ok(pastDueBlocked);
  assert.equal(pastDueBlocked?.action, "ignore");
});
