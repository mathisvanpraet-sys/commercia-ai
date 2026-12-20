import type { PlanId } from "@/lib/catalog";

export type SubscriptionEntitlementInput = {
  plan: PlanId;
  stripeStatus?: string | null;
  graceExpiresAt?: string | Date | null;
};

const PAID: ReadonlySet<PlanId> = new Set(["premium", "pro", "business"]);
const FAILURE_STATUSES = new Set(["past_due", "unpaid"]);
/** Stripe statuses that must never retain paid entitlements (even if plan column lags). */
const DENY_PAID_STATUSES = new Set(["paused", "canceled", "incomplete", "incomplete_expired"]);

function asTime(value: string | Date | null | undefined): number | null {
  if (value == null) return null;
  const ms = value instanceof Date ? value.getTime() : Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

/** True when Stripe reports a payment failure and the grace clock is still in the future. */
export function hasActivePaymentGrace(
  input: Pick<SubscriptionEntitlementInput, "stripeStatus" | "graceExpiresAt">,
  now: Date = new Date(),
): boolean {
  const status = (input.stripeStatus ?? "").trim().toLowerCase();
  if (!FAILURE_STATUSES.has(status)) return false;
  const expires = asTime(input.graceExpiresAt);
  if (expires == null) return false;
  return expires > now.getTime();
}

/**
 * Entitlement plan for API/UI/quotas.
 * After stripe_grace_expires_at, paid plans under past_due/unpaid are treated as free
 * even if expire_stripe_payment_graces has not run yet.
 */
export function effectivePlan(
  input: SubscriptionEntitlementInput,
  now: Date = new Date(),
): PlanId {
  if (!PAID.has(input.plan)) return input.plan;

  const status = (input.stripeStatus ?? "").trim().toLowerCase();
  // Defense in depth: paused/canceled rows must not keep Premium/Pro/Business rights.
  if (DENY_PAID_STATUSES.has(status)) return "free";

  if (!FAILURE_STATUSES.has(status)) return input.plan;

  const expires = asTime(input.graceExpiresAt);
  // past_due/unpaid without a grace timestamp: fail closed to free.
  if (expires == null) return "free";
  if (expires <= now.getTime()) return "free";
  return input.plan;
}

export function billingPaymentIssue(
  input: SubscriptionEntitlementInput,
  now: Date = new Date(),
): boolean {
  return hasActivePaymentGrace(input, now);
}
