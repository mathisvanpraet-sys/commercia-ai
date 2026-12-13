import "server-only";

import Stripe from "stripe";
import { readStripeMode, secretMatchesStripeMode } from "@/lib/billing/prices";

export function createStripeClient(): Stripe | null {
  const secret = process.env.STRIPE_SECRET_KEY?.trim();
  const mode = readStripeMode();
  if (!secret || !secretMatchesStripeMode(secret, mode)) return null;
  return new Stripe(secret);
}

export function refId(value: string | { id: string } | null | undefined): string | null {
  if (!value) return null;
  return typeof value === "string" ? value : value.id;
}

export function subscriptionIdFromInvoice(invoice: Stripe.Invoice): string | null {
  const fromParent = invoice.parent?.subscription_details?.subscription;
  return refId(fromParent);
}

export function priceIdFromSubscription(subscription: Stripe.Subscription): string | null {
  const item = subscription.items?.data?.[0];
  const price = item?.price;
  if (!price) return null;
  return typeof price === "string" ? price : price.id;
}
