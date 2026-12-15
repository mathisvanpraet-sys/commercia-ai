import type { PlanId } from "../catalog.ts";

export type PaidPlanId = Exclude<PlanId, "free">;

export type StripePriceMap = {
  premium: string;
  pro: string;
  business: string;
};

export const STRIPE_WEBHOOK_TOLERANCE_SECONDS = 300;

/** Subset of env vars used for Stripe Price mapping (tests need not satisfy NodeJS.ProcessEnv). */
export type StripePriceEnv = {
  STRIPE_PRICE_PREMIUM?: string;
  STRIPE_PRICE_PRO?: string;
  STRIPE_PRICE_BUSINESS?: string;
};

export function readStripePriceMap(
  env: StripePriceEnv = process.env as StripePriceEnv,
): StripePriceMap | null {
  const premium = env.STRIPE_PRICE_PREMIUM?.trim() ?? "";
  const pro = env.STRIPE_PRICE_PRO?.trim() ?? "";
  const business = env.STRIPE_PRICE_BUSINESS?.trim() ?? "";
  if (!premium || !pro || !business) return null;
  if (new Set([premium, pro, business]).size !== 3) return null;
  return { premium, pro, business };
}

export function planFromPriceId(
  priceId: string | null | undefined,
  prices: StripePriceMap,
): PaidPlanId | null {
  if (!priceId) return null;
  if (priceId === prices.premium) return "premium";
  if (priceId === prices.pro) return "pro";
  if (priceId === prices.business) return "business";
  return null;
}

export function priceIdForPlan(plan: PaidPlanId, prices: StripePriceMap): string {
  return prices[plan];
}

export type StripeMode = "test" | "live";

/**
 * Absent or invalid STRIPE_MODE → test (fail closed for live).
 * VERCEL_ENV=preview always forces test — Preview must never run Live Stripe.
 */
export function readStripeMode(
  raw: string | null | undefined = process.env.STRIPE_MODE,
  vercelEnv: string | null | undefined = process.env.VERCEL_ENV,
): StripeMode {
  if ((vercelEnv ?? "").trim() === "preview") return "test";
  return raw?.trim().toLowerCase() === "live" ? "live" : "test";
}

export function secretMatchesStripeMode(
  secret: string | null | undefined,
  mode: StripeMode,
): boolean {
  const key = secret?.trim() ?? "";
  if (!key) return false;
  if (mode === "live") return key.startsWith("sk_live_");
  return key.startsWith("sk_test_");
}

export function isTestStripeSecret(secret: string | null | undefined): boolean {
  return secretMatchesStripeMode(secret, "test");
}
