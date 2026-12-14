import Stripe from "stripe";
import { NextResponse } from "next/server";
import {
  readStripeMode,
  readStripePriceMap,
  STRIPE_WEBHOOK_TOLERANCE_SECONDS,
} from "@/lib/billing/prices";
import { billingLog } from "@/lib/billing/webhook-log";
import {
  decideCheckoutSessionCompleted,
  decideInvoicePaid,
  decideInvoicePaymentFailed,
  decideSubscriptionDeleted,
  decideSubscriptionUpdated,
  rejectLivemodeMismatch,
  type WebhookDecision,
} from "@/lib/billing/webhook-logic";
import {
  createStripeClient,
  priceIdFromSubscription,
  refId,
  subscriptionIdFromInvoice,
} from "@/lib/billing/stripe-server";
import {
  applyWebhookDecision,
  claimStripeEvent,
  releaseStripeEvent,
} from "@/lib/billing/stripe-store";
import { createSupabaseAdminClient } from "@/lib/server/supabase-admin";

async function resolveCheckoutPriceId(
  stripe: Stripe,
  session: Stripe.Checkout.Session,
): Promise<string | null> {
  if (session.line_items?.data?.[0]?.price) {
    const price = session.line_items.data[0].price;
    return typeof price === "string" ? price : price.id;
  }
  const full = await stripe.checkout.sessions.retrieve(session.id, {
    expand: ["line_items.data.price"],
  });
  const price = full.line_items?.data?.[0]?.price;
  if (!price) return null;
  return typeof price === "string" ? price : price.id;
}

async function loadSubscription(
  stripe: Stripe,
  subscriptionId: string,
): Promise<Stripe.Subscription> {
  return stripe.subscriptions.retrieve(subscriptionId);
}

async function decisionForEvent(
  stripe: Stripe,
  event: Stripe.Event,
): Promise<WebhookDecision> {
  const prices = readStripePriceMap();
  if (!prices) {
    return { action: "reject", reason: "stripe_price_env_incomplete" };
  }

  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object as Stripe.Checkout.Session;
      if (session.mode !== "subscription") {
        return { action: "ignore", reason: "non_subscription_session" };
      }
      const subscriptionId = refId(session.subscription);
      if (!subscriptionId) {
        return { action: "reject", reason: "missing_subscription_id" };
      }
      // Live Stripe status is the source of truth against out-of-order reactivation (H3).
      const subscription = await loadSubscription(stripe, subscriptionId);
      const priceId =
        (await resolveCheckoutPriceId(stripe, session)) ?? priceIdFromSubscription(subscription);
      return decideCheckoutSessionCompleted({
        paymentStatus: session.payment_status,
        status: session.status,
        clientReferenceId: session.client_reference_id,
        metadataUserId: session.metadata?.user_id ?? subscription.metadata?.user_id,
        customerId: refId(session.customer) ?? refId(subscription.customer),
        subscriptionId: subscription.id,
        subscriptionStatus: subscription.status,
        priceId,
        prices,
      });
    }
    case "invoice.paid": {
      const invoice = event.data.object as Stripe.Invoice;
      const subscriptionId = subscriptionIdFromInvoice(invoice);
      if (!subscriptionId) {
        return { action: "reject", reason: "invoice_missing_subscription" };
      }
      const subscription = await loadSubscription(stripe, subscriptionId);
      return decideInvoicePaid({
        billingReason: invoice.billing_reason,
        userId: subscription.metadata?.user_id,
        customerId: refId(subscription.customer),
        subscriptionId: subscription.id,
        subscriptionStatus: subscription.status,
        priceId: priceIdFromSubscription(subscription),
        prices,
      });
    }
    case "invoice.payment_failed": {
      const invoice = event.data.object as Stripe.Invoice;
      const subscriptionId = subscriptionIdFromInvoice(invoice);
      if (!subscriptionId) {
        return { action: "ignore", reason: "payment_failed_without_subscription" };
      }
      const subscription = await loadSubscription(stripe, subscriptionId);
      return decideInvoicePaymentFailed({
        userId: subscription.metadata?.user_id,
        subscriptionId: subscription.id,
        priceId: priceIdFromSubscription(subscription),
        subscriptionStatus: subscription.status,
        cancellationReason: subscription.cancellation_details?.reason ?? null,
      });
    }
    case "customer.subscription.deleted": {
      const subscription = event.data.object as Stripe.Subscription;
      return decideSubscriptionDeleted({
        userId: subscription.metadata?.user_id,
        subscriptionId: subscription.id,
        cancellationReason: subscription.cancellation_details?.reason ?? null,
      });
    }
    case "customer.subscription.updated": {
      const subscription = event.data.object as Stripe.Subscription;
      return decideSubscriptionUpdated({
        status: subscription.status,
        userId: subscription.metadata?.user_id,
        customerId: refId(subscription.customer),
        subscriptionId: subscription.id,
        priceId: priceIdFromSubscription(subscription),
        prices,
        cancellationReason: subscription.cancellation_details?.reason ?? null,
      });
    }
    default:
      return { action: "ignore", reason: `unhandled_type_${event.type}` };
  }
}

export async function POST(request: Request) {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  const stripe = createStripeClient();
  const admin = createSupabaseAdminClient();

  if (!webhookSecret || !stripe || !admin) {
    return NextResponse.json({ error: "Le paiement n'est pas encore activé." }, { status: 503 });
  }

  const payload = await request.text();
  const signature = request.headers.get("stripe-signature") ?? "";

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(
      payload,
      signature,
      webhookSecret,
      STRIPE_WEBHOOK_TOLERANCE_SECONDS,
    );
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "invalid_signature";
    billingLog("warn", "signature_verification_failed", {
      reason: message.includes("timestamp") ? "timestamp_tolerance" : "invalid_signature",
    });
    return NextResponse.json({ error: "Signature de paiement invalide." }, { status: 400 });
  }

  billingLog("info", "event_received", {
    eventId: event.id,
    type: event.type,
    livemode: event.livemode,
  });

  const modeMismatch = rejectLivemodeMismatch(event.livemode, readStripeMode());
  if (modeMismatch?.action === "reject") {
    billingLog("warn", "livemode_mismatch", {
      eventId: event.id,
      type: event.type,
      livemode: event.livemode,
      reason: modeMismatch.reason,
    });
    return NextResponse.json({ error: modeMismatch.reason }, { status: 400 });
  }

  const claim = await claimStripeEvent(admin, event.id, event.type);
  if (claim === "error") {
    billingLog("error", "claim_failed", { eventId: event.id, type: event.type });
    return NextResponse.json({ error: "Journal d'événements indisponible." }, { status: 500 });
  }
  if (claim === "duplicate") {
    billingLog("info", "duplicate_ignored", { eventId: event.id, type: event.type });
    return NextResponse.json({ received: true, duplicate: true });
  }

  try {
    const decision = await decisionForEvent(stripe, event);
    billingLog("info", "decision", {
      eventId: event.id,
      type: event.type,
      action: decision.action,
      reason: "reason" in decision ? decision.reason : undefined,
      plan: "plan" in decision ? decision.plan : undefined,
      keepPlan: "keepPlan" in decision ? decision.keepPlan : undefined,
    });

    if (decision.action === "reject") {
      await releaseStripeEvent(admin, event.id);
      return NextResponse.json({ error: decision.reason }, { status: 400 });
    }

    if (decision.action === "ignore") {
      return NextResponse.json({ received: true, ignored: decision.reason });
    }

    const error = await applyWebhookDecision(admin, decision);
    if (error) {
      await releaseStripeEvent(admin, event.id);
      billingLog("error", "supabase_apply_failed", {
        eventId: event.id,
        type: event.type,
        action: decision.action,
        code: error.code ?? null,
      });
      return NextResponse.json({ error: "L'offre n'a pas pu être mise à jour." }, { status: 500 });
    }

    billingLog("info", "applied", {
      eventId: event.id,
      type: event.type,
      action: decision.action,
    });
    return NextResponse.json({ received: true });
  } catch (cause) {
    await releaseStripeEvent(admin, event.id);
    billingLog("error", "handler_exception", {
      eventId: event.id,
      type: event.type,
      name: cause instanceof Error ? cause.name : "unknown",
    });
    return NextResponse.json({ error: "Traitement du paiement interrompu." }, { status: 500 });
  }
}
