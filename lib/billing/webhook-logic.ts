import type { PaidPlanId, StripeMode, StripePriceMap } from "./prices.ts";
import { planFromPriceId } from "./prices.ts";

export type StripeStatus = "active" | "past_due" | "canceled" | "unpaid" | "incomplete";

/**
 * Payment-failure policy (documented + enforced here):
 * - invoice.payment_failed / past_due / unpaid → keep the current paid plan entitlements
 *   while Stripe retries; only record stripe_status = past_due (or unpaid).
 * - customer.subscription.deleted → downgrade to free and clear Stripe linkage.
 * - Never upgrade from payment_failed.
 *
 * Out-of-order / stale activation (H3):
 * - Activation is allowed only when the live Stripe subscription status is activatable
 *   (active | trialing). canceled / incomplete_expired / other states are rejected so a
 *   late checkout.session.completed or invoice.paid cannot revive a terminated sub.
 */
export type WebhookDecision =
  | {
      action: "activate";
      userId: string;
      plan: PaidPlanId;
      priceId: string;
      customerId: string | null;
      subscriptionId: string | null;
      stripeStatus: "active";
    }
  | {
      action: "deactivate";
      userId: string;
      subscriptionId: string | null;
      stripeStatus: "canceled";
    }
  | {
      action: "mark_past_due";
      userId: string;
      subscriptionId: string | null;
      priceId: string | null;
      stripeStatus: "past_due" | "unpaid";
      keepPlan: true;
    }
  | { action: "ignore"; reason: string }
  | { action: "reject"; reason: string };

const ACTIVATABLE_STATUSES = new Set(["active", "trialing"]);

/**
 * Live Stripe subscription status gate before any paid-plan activation.
 * Terminal / non-activatable statuses → ignore (HTTP 200, claim kept) so Stripe
 * does not retry forever, while activation is still refused.
 */
export function gateSubscriptionForActivation(
  subscriptionStatus: string | null | undefined,
): WebhookDecision | null {
  const status = (subscriptionStatus ?? "").trim();
  if (!status) {
    return { action: "reject", reason: "missing_subscription_status" };
  }
  if (ACTIVATABLE_STATUSES.has(status)) return null;
  if (status === "canceled") {
    return { action: "ignore", reason: "subscription_canceled_not_activatable" };
  }
  if (status === "incomplete_expired") {
    return { action: "ignore", reason: "subscription_incomplete_expired_not_activatable" };
  }
  return { action: "ignore", reason: "subscription_status_not_activatable" };
}

export function rejectLivemodeMismatch(
  livemode: boolean,
  mode: StripeMode,
): WebhookDecision | null {
  if (mode === "test" && livemode) {
    return { action: "reject", reason: "live_event_rejected_in_test_mode" };
  }
  if (mode === "live" && !livemode) {
    return { action: "reject", reason: "test_event_rejected_in_live_mode" };
  }
  return null;
}

export function decideCheckoutSessionCompleted(input: {
  paymentStatus: string | null | undefined;
  status: string | null | undefined;
  clientReferenceId: string | null | undefined;
  metadataUserId: string | null | undefined;
  customerId: string | null | undefined;
  subscriptionId: string | null | undefined;
  subscriptionStatus: string | null | undefined;
  priceId: string | null | undefined;
  prices: StripePriceMap;
}): WebhookDecision {
  if (input.paymentStatus !== "paid") {
    return { action: "reject", reason: "payment_not_confirmed" };
  }
  if (input.status && input.status !== "complete") {
    return { action: "reject", reason: "session_not_complete" };
  }
  if (!input.subscriptionId?.trim()) {
    return { action: "reject", reason: "missing_subscription_id" };
  }

  const blocked = gateSubscriptionForActivation(input.subscriptionStatus);
  if (blocked) return blocked;

  const userId = input.clientReferenceId?.trim() || input.metadataUserId?.trim() || "";
  if (!userId) return { action: "reject", reason: "missing_user_id" };

  const plan = planFromPriceId(input.priceId, input.prices);
  if (!plan || !input.priceId) {
    return { action: "reject", reason: "unknown_or_unmapped_price_id" };
  }

  return {
    action: "activate",
    userId,
    plan,
    priceId: input.priceId,
    customerId: input.customerId ?? null,
    subscriptionId: input.subscriptionId,
    stripeStatus: "active",
  };
}

export function decideInvoicePaid(input: {
  billingReason: string | null | undefined;
  userId: string | null | undefined;
  customerId: string | null | undefined;
  subscriptionId: string | null | undefined;
  subscriptionStatus: string | null | undefined;
  priceId: string | null | undefined;
  prices: StripePriceMap;
}): WebhookDecision {
  const userId = input.userId?.trim() || "";
  if (!userId) return { action: "reject", reason: "missing_user_id_on_subscription" };
  if (!input.subscriptionId) return { action: "reject", reason: "missing_subscription_id" };

  const blocked = gateSubscriptionForActivation(input.subscriptionStatus);
  if (blocked) return blocked;

  const plan = planFromPriceId(input.priceId, input.prices);
  if (!plan || !input.priceId) {
    return { action: "reject", reason: "unknown_or_unmapped_price_id" };
  }

  return {
    action: "activate",
    userId,
    plan,
    priceId: input.priceId,
    customerId: input.customerId ?? null,
    subscriptionId: input.subscriptionId,
    stripeStatus: "active",
  };
}

export function decideSubscriptionDeleted(input: {
  userId: string | null | undefined;
  subscriptionId: string | null | undefined;
}): WebhookDecision {
  const userId = input.userId?.trim() || "";
  if (!userId) return { action: "reject", reason: "missing_user_id_on_subscription" };
  return {
    action: "deactivate",
    userId,
    subscriptionId: input.subscriptionId ?? null,
    stripeStatus: "canceled",
  };
}

export function decidePaymentFailedOrPastDue(input: {
  userId: string | null | undefined;
  subscriptionId: string | null | undefined;
  priceId: string | null | undefined;
  status: "past_due" | "unpaid";
}): WebhookDecision {
  const userId = input.userId?.trim() || "";
  if (!userId) return { action: "reject", reason: "missing_user_id_on_subscription" };
  return {
    action: "mark_past_due",
    userId,
    subscriptionId: input.subscriptionId ?? null,
    priceId: input.priceId ?? null,
    stripeStatus: input.status,
    keepPlan: true,
  };
}

export function decideSubscriptionUpdated(input: {
  status: string | null | undefined;
  userId: string | null | undefined;
  customerId: string | null | undefined;
  subscriptionId: string | null | undefined;
  priceId: string | null | undefined;
  prices: StripePriceMap;
}): WebhookDecision {
  const status = input.status ?? "";
  if (status === "past_due" || status === "unpaid") {
    return decidePaymentFailedOrPastDue({
      userId: input.userId,
      subscriptionId: input.subscriptionId,
      priceId: input.priceId,
      status,
    });
  }
  if (status === "active" || status === "trialing") {
    return decideInvoicePaid({
      billingReason: "subscription_update",
      userId: input.userId,
      customerId: input.customerId,
      subscriptionId: input.subscriptionId,
      subscriptionStatus: status,
      priceId: input.priceId,
      prices: input.prices,
    });
  }
  if (status === "canceled" || status === "incomplete_expired") {
    return decideSubscriptionDeleted({
      userId: input.userId,
      subscriptionId: input.subscriptionId,
    });
  }
  return { action: "ignore", reason: `subscription_status_${status || "unknown"}` };
}

/** Local reducer for order/idempotence tests (mirrors intended DB effects, no I/O). */
export type LocalBillingSnapshot = {
  plan: "free" | PaidPlanId;
  stripeStatus: string | null;
  subscriptionId: string | null;
};

export function applyDecisionLocally(
  state: LocalBillingSnapshot,
  decision: WebhookDecision,
): LocalBillingSnapshot {
  if (decision.action === "activate") {
    return {
      plan: decision.plan,
      stripeStatus: "active",
      subscriptionId: decision.subscriptionId,
    };
  }
  if (decision.action === "deactivate") {
    return {
      plan: "free",
      stripeStatus: "canceled",
      subscriptionId: null,
    };
  }
  if (decision.action === "mark_past_due") {
    return {
      ...state,
      stripeStatus: decision.stripeStatus,
      subscriptionId: decision.subscriptionId ?? state.subscriptionId,
    };
  }
  return state;
}
