import type { PaidPlanId, StripeMode, StripePriceMap } from "./prices.ts";
import { planFromPriceId } from "./prices.ts";

export type StripeStatus =
  | "active"
  | "past_due"
  | "canceled"
  | "unpaid"
  | "incomplete"
  | "paused";

/**
 * Days of paid entitlements kept after Stripe ends a subscription for payment failure.
 * SQL mark_stripe_past_due uses interval '7 days'; keep this constant in sync.
 * Enforced by: effectivePlan (API), record_generation (SQL), expire-graces cron (Production).
 */
export const STRIPE_PAYMENT_GRACE_DAYS = 7;

/**
 * Payment-failure & cancellation policy:
 * - invoice.payment_failed / past_due / unpaid → keep paid plan; record stripe_status; start grace clock once.
 * - customer.subscription.deleted|updated canceled with cancellation_details.reason in
 *   { payment_failed, payment_disputed } → same as past_due (do NOT drop to free yet).
 * - Voluntary / other cancellation (cancellation_requested, missing reason, etc.) → free immediately.
 * - subscription.updated status=paused → free immediately (no paid entitlements while paused).
 * - After grace_expires_at: effectivePlan → free; record_generation materializes free; cron expires rows.
 * - Never activate from payment_failed. Late activation blocked unless live sub is active|trialing (H3).
 * - Late payment_failed after voluntary free → ignore / SQL no-op on non-paid plans.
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

const PAYMENT_FAILURE_CANCEL_REASONS = new Set(["payment_failed", "payment_disputed"]);

export function isPaymentFailureCancellationReason(
  reason: string | null | undefined,
): boolean {
  const value = reason?.trim().toLowerCase() ?? "";
  return PAYMENT_FAILURE_CANCEL_REASONS.has(value);
}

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
  if (status === "paused") {
    return { action: "ignore", reason: "subscription_paused_not_activatable" };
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
  // Trials / 100% coupons use no_payment_required; unpaid/processing stay rejected.
  const paymentOk =
    input.paymentStatus === "paid" || input.paymentStatus === "no_payment_required";
  if (!paymentOk) {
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

  const clientReferenceId = input.clientReferenceId?.trim() || "";
  const metadataUserId = input.metadataUserId?.trim() || "";
  if (clientReferenceId && metadataUserId && clientReferenceId !== metadataUserId) {
    return { action: "reject", reason: "user_id_mismatch" };
  }
  const userId = clientReferenceId || metadataUserId;
  if (!userId) return { action: "reject", reason: "missing_user_id" };
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId)) {
    return { action: "reject", reason: "invalid_user_id" };
  }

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
  cancellationReason?: string | null | undefined;
}): WebhookDecision {
  const userId = input.userId?.trim() || "";
  if (!userId) return { action: "reject", reason: "missing_user_id_on_subscription" };

  if (isPaymentFailureCancellationReason(input.cancellationReason)) {
    return decidePaymentFailedOrPastDue({
      userId,
      subscriptionId: input.subscriptionId ?? null,
      priceId: null,
      status: "past_due",
    });
  }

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

/**
 * After a voluntary cancel, a late invoice.payment_failed must not paint past_due
 * onto a free account. Caller passes the live Stripe subscription status + reason.
 */
export function decideInvoicePaymentFailed(input: {
  userId: string | null | undefined;
  subscriptionId: string | null | undefined;
  priceId: string | null | undefined;
  subscriptionStatus: string | null | undefined;
  cancellationReason?: string | null | undefined;
}): WebhookDecision {
  const status = (input.subscriptionStatus ?? "").trim();
  if (status === "canceled" || status === "incomplete_expired") {
    if (!isPaymentFailureCancellationReason(input.cancellationReason)) {
      return { action: "ignore", reason: "payment_failed_after_voluntary_cancel" };
    }
  }
  return decidePaymentFailedOrPastDue({
    userId: input.userId,
    subscriptionId: input.subscriptionId,
    priceId: input.priceId,
    status: "past_due",
  });
}

export function decideSubscriptionUpdated(input: {
  status: string | null | undefined;
  userId: string | null | undefined;
  customerId: string | null | undefined;
  subscriptionId: string | null | undefined;
  priceId: string | null | undefined;
  prices: StripePriceMap;
  cancellationReason?: string | null | undefined;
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
      cancellationReason: input.cancellationReason,
    });
  }
  // Paused = no billing collection; fail closed to free (resume via active/trialing → activate).
  if (status === "paused") {
    return decideSubscriptionDeleted({
      userId: input.userId,
      subscriptionId: input.subscriptionId,
      cancellationReason: "cancellation_requested",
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
    if (state.plan === "free") {
      return state;
    }
    return {
      ...state,
      stripeStatus: decision.stripeStatus,
      subscriptionId: decision.subscriptionId ?? state.subscriptionId,
    };
  }
  return state;
}
