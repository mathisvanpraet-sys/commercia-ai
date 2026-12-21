/**
 * Query-string Vercel protection bypass is reserved for Stripe TEST webhooks.
 * A leaked webhook URL must not unlock dashboard or other API routes.
 */

export const STRIPE_WEBHOOK_PATH = "/api/billing/webhook";
export const VERCEL_PROTECTION_BYPASS_QUERY = "x-vercel-protection-bypass";

export function queryBypassPresent(searchParams: URLSearchParams): boolean {
  const value = searchParams.get(VERCEL_PROTECTION_BYPASS_QUERY);
  return typeof value === "string" && value.trim().length > 0;
}

export function shouldRejectQueryBypass(pathname: string, searchParams: URLSearchParams): boolean {
  if (!queryBypassPresent(searchParams)) return false;
  return pathname !== STRIPE_WEBHOOK_PATH;
}

export function isStripeWebhookPath(pathname: string): boolean {
  return pathname === STRIPE_WEBHOOK_PATH;
}
