/**
 * Pure Stripe object helpers (no secrets, safe for unit tests).
 */

export function refId(value: string | { id: string } | null | undefined): string | null {
  if (!value) return null;
  return typeof value === "string" ? value : value.id;
}

type InvoiceLike = {
  parent?: { subscription_details?: { subscription?: string | { id: string } | null } | null } | null;
  subscription?: string | { id: string } | null;
};

export function subscriptionIdFromInvoice(invoice: InvoiceLike): string | null {
  const fromParent = invoice.parent?.subscription_details?.subscription;
  // Legacy Stripe Invoice.subscription still appears on older payloads.
  return refId(fromParent) ?? refId(invoice.subscription);
}

type SubscriptionLike = {
  items?: { data?: Array<{ price?: string | { id: string } | null }> };
};

export function priceIdFromSubscription(subscription: SubscriptionLike): string | null {
  const item = subscription.items?.data?.[0];
  const price = item?.price;
  if (!price) return null;
  return typeof price === "string" ? price : price.id;
}
