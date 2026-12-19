import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { WebhookDecision } from "@/lib/billing/webhook-logic";

export async function claimStripeEvent(
  admin: SupabaseClient,
  eventId: string,
  eventType: string,
): Promise<"claimed" | "duplicate" | "error"> {
  const { data, error } = await admin.rpc("claim_stripe_event", {
    p_event_id: eventId,
    p_event_type: eventType,
  });
  if (error) return "error";
  return data === true ? "claimed" : "duplicate";
}

export async function releaseStripeEvent(admin: SupabaseClient, eventId: string) {
  await admin.rpc("release_stripe_event", { p_event_id: eventId });
}

export async function applyWebhookDecision(admin: SupabaseClient, decision: WebhookDecision) {
  if (decision.action === "activate") {
    const { error } = await admin.rpc("apply_stripe_subscription", {
      p_user_id: decision.userId,
      p_plan: decision.plan,
      p_stripe_customer_id: decision.customerId,
      p_stripe_subscription_id: decision.subscriptionId,
      p_stripe_price_id: decision.priceId,
      p_stripe_status: decision.stripeStatus,
    });
    return error;
  }

  if (decision.action === "deactivate") {
    const { error } = await admin.rpc("apply_stripe_cancellation", {
      p_user_id: decision.userId,
      p_stripe_subscription_id: decision.subscriptionId,
    });
    return error;
  }

  if (decision.action === "mark_past_due") {
    const { data: current } = await admin
      .from("subscriptions")
      .select("stripe_subscription_id")
      .eq("user_id", decision.userId)
      .maybeSingle();
    const storedId =
      typeof current?.stripe_subscription_id === "string"
        ? current.stripe_subscription_id.trim()
        : "";
    if (storedId && storedId !== decision.subscriptionId) {
      return null;
    }
    const { error } = await admin.rpc("mark_stripe_past_due", {
      p_user_id: decision.userId,
      p_stripe_subscription_id: decision.subscriptionId,
      p_stripe_price_id: decision.priceId,
      p_stripe_status: decision.stripeStatus,
    });
    return error;
  }

  return null;
}

/** Cron / ops: drop paid plans whose payment-failure grace window has elapsed. */
export async function expireStripePaymentGraces(admin: SupabaseClient) {
  const { data, error } = await admin.rpc("expire_stripe_payment_graces");
  return { expired: typeof data === "number" ? data : 0, error };
}
