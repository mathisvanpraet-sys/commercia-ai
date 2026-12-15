import "server-only";

import Stripe from "stripe";
import { readStripeMode, secretMatchesStripeMode } from "@/lib/billing/prices";
import {
  priceIdFromSubscription as priceIdFromSubscriptionRef,
  refId as refIdPure,
  subscriptionIdFromInvoice as subscriptionIdFromInvoiceRef,
} from "@/lib/billing/stripe-refs";

export function createStripeClient(): Stripe | null {
  const secret = process.env.STRIPE_SECRET_KEY?.trim();
  const mode = readStripeMode();
  const vercelEnv = process.env.VERCEL_ENV?.trim();

  // Preview: never accept Live secrets even if misconfigured.
  if (vercelEnv === "preview" && secret?.startsWith("sk_live_")) {
    return null;
  }

  if (!secret || !secretMatchesStripeMode(secret, mode)) return null;
  return new Stripe(secret);
}

export const refId = refIdPure;
export const subscriptionIdFromInvoice = subscriptionIdFromInvoiceRef;
export const priceIdFromSubscription = priceIdFromSubscriptionRef;
