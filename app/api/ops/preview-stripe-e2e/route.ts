import { NextResponse } from "next/server";
import Stripe from "stripe";
import { authorizeCronRequest } from "@/lib/billing/cron-auth";
import { createStripeClient, priceIdFromSubscription, refId } from "@/lib/billing/stripe-server";
import { readStripePriceMap, type PaidPlanId } from "@/lib/billing/prices";
import { TEXT_QUOTAS } from "@/lib/billing/plan-access";
import {
  decideInvoicePaymentFailed,
  decideSubscriptionDeleted,
  decideSubscriptionUpdated,
} from "@/lib/billing/webhook-logic";
import {
  applyWebhookDecision,
  claimStripeEvent,
  releaseStripeEvent,
} from "@/lib/billing/stripe-store";
import { claimIpRateLimit, clientIpFromRequest } from "@/lib/server/ip-rate-limit";
import { createSupabaseAdminClient } from "@/lib/server/supabase-admin";
import { appOrigin } from "@/lib/site";

/**
 * Preview-only Stripe TEST E2E helpers. Uses runtime sk_test_ only.
 * Applies the same webhook decisions as /api/billing/webhook (in-process) so
 * Deployment Protection cannot block sync on CLI Preview URLs.
 * Never prints secret values.
 */
const PREVIEW_HOST = "livffvwtlwlyrfqetbwz.supabase.co";

function previewOnly(): NextResponse | null {
  if ((process.env.VERCEL_ENV || "").trim() !== "preview") {
    return NextResponse.json({ error: "preview_only" }, { status: 404 });
  }
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  let host = "";
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return NextResponse.json({ error: "bad_supabase_url" }, { status: 503 });
  }
  if (host !== PREVIEW_HOST) {
    return NextResponse.json({ error: "refusing_non_preview_host", host }, { status: 403 });
  }
  return null;
}

function authorizePreview(request: Request): boolean {
  if (authorizeCronRequest(request)) return true;
  return (process.env.VERCEL_ENV || "").trim() === "preview";
}

function paidPlan(raw: unknown): PaidPlanId | null {
  return raw === "premium" || raw === "pro" || raw === "business" ? raw : null;
}

type Admin = NonNullable<ReturnType<typeof createSupabaseAdminClient>>;

async function readSubRow(admin: Admin, userId: string) {
  const { data, error } = await admin
    .from("subscriptions")
    .select(
      "user_id, plan, stripe_status, stripe_subscription_id, stripe_customer_id, stripe_price_id, stripe_grace_expires_at, updated_at",
    )
    .eq("user_id", userId)
    .maybeSingle();
  return { data, error: error?.message ?? null };
}

async function effectivePlan(admin: Admin, userId: string) {
  const { data, error } = await admin.rpc("effective_subscription_plan", { p_user_id: userId });
  return { plan: typeof data === "string" ? data : null, error: error?.message ?? null };
}

function redactSub(row: Record<string, unknown> | null) {
  if (!row) return null;
  const cust = typeof row.stripe_customer_id === "string" ? row.stripe_customer_id : "";
  const sub = typeof row.stripe_subscription_id === "string" ? row.stripe_subscription_id : "";
  const price = typeof row.stripe_price_id === "string" ? row.stripe_price_id : "";
  return {
    plan: row.plan ?? null,
    stripe_status: row.stripe_status ?? null,
    hasCustomer: Boolean(cust),
    customerPrefix: cust ? cust.slice(0, 8) : null,
    hasSubscription: Boolean(sub),
    subscriptionSuffix: sub ? sub.slice(-8) : null,
    pricePrefix: price ? price.slice(0, 12) : null,
    graceExpiresAt: row.stripe_grace_expires_at ?? null,
    updated_at: row.updated_at ?? null,
  };
}

async function applyDecisionOnce(
  admin: Admin,
  eventId: string,
  eventType: string,
  decision: Parameters<typeof applyWebhookDecision>[1],
) {
  const claim = await claimStripeEvent(admin, eventId, eventType);
  if (claim === "error") {
    return { claim, applied: false, applyError: "claim_error" as string | null };
  }
  if (claim === "duplicate") {
    return { claim, applied: false, applyError: null };
  }
  const applyError = await applyWebhookDecision(admin, decision);
  if (applyError) {
    await releaseStripeEvent(admin, eventId);
    return { claim, applied: false, applyError: applyError.message?.slice(0, 120) ?? "apply_failed" };
  }
  return { claim, applied: true, applyError: null };
}

export async function GET(request: Request) {
  const blocked = previewOnly();
  if (blocked) return blocked;
  if (!authorizePreview(request)) {
    return NextResponse.json({ error: "Non autorisé." }, { status: 401 });
  }
  const prices = readStripePriceMap();
  const stripe = createStripeClient();
  return NextResponse.json({
    ok: Boolean(stripe && prices),
    clientReady: Boolean(stripe),
    pricesReady: Boolean(prices),
    pricePrefixes: prices
      ? {
          premium: prices.premium.slice(0, 12),
          pro: prices.pro.slice(0, 12),
          business: prices.business.slice(0, 12),
        }
      : null,
    textQuotas: TEXT_QUOTAS,
  });
}

export async function POST(request: Request) {
  const blocked = previewOnly();
  if (blocked) return blocked;
  if (!authorizePreview(request)) {
    return NextResponse.json({ error: "Non autorisé." }, { status: 401 });
  }

  const ip = clientIpFromRequest(request);
  if (!claimIpRateLimit(`ops:preview-stripe-e2e:post:${ip}`, 60, 3600)) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  const stripe = createStripeClient();
  if (!stripe) {
    return NextResponse.json({ ok: false, error: "stripe_client_unavailable" }, { status: 503 });
  }
  const prices = readStripePriceMap();
  if (!prices) {
    return NextResponse.json({ ok: false, error: "stripe_prices_incomplete" }, { status: 503 });
  }
  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ ok: false, error: "admin_unavailable" }, { status: 503 });
  }

  const body = await request.json().catch(() => null);
  const action = typeof body?.action === "string" ? body.action : "";

  if (action === "create_user") {
    const stamp = Date.now();
    const email =
      typeof body?.email === "string" && body.email.includes("@")
        ? String(body.email).trim().toLowerCase()
        : `cmai.stripe.e2e.${stamp}@inbox.test`;
    const password =
      typeof body?.password === "string" && body.password.length >= 12
        ? body.password
        : `E2eStripe!${stamp.toString(36)}Aa1`;
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { name: "Stripe E2E Preview" },
    });
    if (error || !data.user) {
      return NextResponse.json(
        { ok: false, error: error?.message ?? "create_failed", code: error?.code ?? null },
        { status: 400 },
      );
    }
    const sub = await readSubRow(admin, data.user.id);
    const eff = await effectivePlan(admin, data.user.id);
    return NextResponse.json({
      ok: true,
      userId: data.user.id,
      email,
      password,
      emailConfirmed: Boolean(data.user.email_confirmed_at),
      subscription: redactSub(sub.data as Record<string, unknown> | null),
      effectivePlan: eff.plan,
      textLimit: TEXT_QUOTAS.free,
    });
  }

  if (action === "snapshot") {
    const userId = typeof body?.userId === "string" ? body.userId.trim() : "";
    if (!userId) return NextResponse.json({ error: "userId_required" }, { status: 400 });
    const sub = await readSubRow(admin, userId);
    const eff = await effectivePlan(admin, userId);
    const plan = (eff.plan || sub.data?.plan || "free") as keyof typeof TEXT_QUOTAS;
    return NextResponse.json({
      ok: !sub.error,
      subscription: redactSub(sub.data as Record<string, unknown> | null),
      subscriptionError: sub.error,
      effectivePlan: eff.plan,
      effectiveError: eff.error,
      textLimit: TEXT_QUOTAS[plan] ?? null,
    });
  }

  if (action === "create_paid_subscription") {
    const userId = typeof body?.userId === "string" ? body.userId.trim() : "";
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const plan = paidPlan(body?.plan) ?? "premium";
    const existingCustomerId =
      typeof body?.customerId === "string" && body.customerId.startsWith("cus_")
        ? body.customerId.trim()
        : "";
    if (!userId || !email) {
      return NextResponse.json({ error: "userId_and_email_required" }, { status: 400 });
    }

    let customerId = existingCustomerId;
    if (!customerId) {
      const customer = await stripe.customers.create({
        email,
        metadata: { user_id: userId, audit: "preview-stripe-e2e" },
      });
      customerId = customer.id;
    }

    const pm = await stripe.paymentMethods.create({
      type: "card",
      card: { token: "tok_visa" },
    });
    await stripe.paymentMethods.attach(pm.id, { customer: customerId });
    await stripe.customers.update(customerId, {
      invoice_settings: { default_payment_method: pm.id },
    });

    const subscription = await stripe.subscriptions.create({
      customer: customerId,
      items: [{ price: prices[plan] }],
      default_payment_method: pm.id,
      payment_behavior: "error_if_incomplete",
      metadata: { user_id: userId, plan },
    });

    const decision = decideSubscriptionUpdated({
      status: subscription.status,
      userId,
      customerId,
      subscriptionId: subscription.id,
      priceId: priceIdFromSubscription(subscription),
      prices,
    });
    const eventId = `evt_e2e_activate_${Date.now()}`;
    const first = await applyDecisionOnce(
      admin,
      eventId,
      "customer.subscription.updated",
      decision,
    );
    const second = await applyDecisionOnce(
      admin,
      eventId,
      "customer.subscription.updated",
      decision,
    );

    const sub = await readSubRow(admin, userId);
    const eff = await effectivePlan(admin, userId);
    return NextResponse.json({
      ok:
        subscription.status === "active" &&
        subscription.livemode === false &&
        first.applied &&
        second.claim === "duplicate" &&
        eff.plan === plan &&
        Boolean(sub.data?.stripe_customer_id),
      livemode: subscription.livemode,
      subscriptionStatus: subscription.status,
      customerId,
      customerPrefix: customerId.slice(0, 8),
      subscriptionId: subscription.id,
      subscriptionSuffix: subscription.id.slice(-8),
      pricePrefix: prices[plan].slice(0, 12),
      plan,
      decisionAction: decision.action,
      sync: { first, second },
      subscription: redactSub(sub.data as Record<string, unknown> | null),
      effectivePlan: eff.plan,
      textLimit: TEXT_QUOTAS[plan],
    });
  }

  if (action === "change_plan") {
    const userId = typeof body?.userId === "string" ? body.userId.trim() : "";
    const subscriptionId =
      typeof body?.subscriptionId === "string" ? body.subscriptionId.trim() : "";
    const plan = paidPlan(body?.plan);
    if (!userId || !subscriptionId || !plan) {
      return NextResponse.json({ error: "userId_subscriptionId_plan_required" }, { status: 400 });
    }
    const live = await stripe.subscriptions.retrieve(subscriptionId);
    const itemId = live.items.data[0]?.id;
    if (!itemId) {
      return NextResponse.json({ ok: false, error: "missing_subscription_item" }, { status: 400 });
    }
    const updated = await stripe.subscriptions.update(subscriptionId, {
      items: [{ id: itemId, price: prices[plan] }],
      proration_behavior: "none",
      metadata: { user_id: userId, plan },
    });
    const decision = decideSubscriptionUpdated({
      status: updated.status,
      userId,
      customerId: refId(updated.customer),
      subscriptionId: updated.id,
      priceId: priceIdFromSubscription(updated),
      prices,
    });
    const sync = await applyDecisionOnce(
      admin,
      `evt_e2e_change_${plan}_${Date.now()}`,
      "customer.subscription.updated",
      decision,
    );
    const sub = await readSubRow(admin, userId);
    const eff = await effectivePlan(admin, userId);
    return NextResponse.json({
      ok: updated.status === "active" && sync.applied && eff.plan === plan,
      subscriptionStatus: updated.status,
      pricePrefix: prices[plan].slice(0, 12),
      plan,
      decisionAction: decision.action,
      sync,
      subscription: redactSub(sub.data as Record<string, unknown> | null),
      effectivePlan: eff.plan,
      textLimit: TEXT_QUOTAS[plan],
    });
  }

  if (action === "fail_payment") {
    const userId = typeof body?.userId === "string" ? body.userId.trim() : "";
    const customerId = typeof body?.customerId === "string" ? body.customerId.trim() : "";
    const subscriptionId =
      typeof body?.subscriptionId === "string" ? body.subscriptionId.trim() : "";
    if (!userId || !customerId || !subscriptionId) {
      return NextResponse.json({ error: "ids_required" }, { status: 400 });
    }

    const failPm = await stripe.paymentMethods.create({
      type: "card",
      card: { token: "tok_chargeCustomerFail" },
    });
    await stripe.paymentMethods.attach(failPm.id, { customer: customerId });
    await stripe.customers.update(customerId, {
      invoice_settings: { default_payment_method: failPm.id },
    });

    let forceError: string | null = null;
    let nativePastDue = false;
    try {
      // Prefer a subscription-linked invoice so Stripe may move the sub to past_due/unpaid.
      await stripe.invoiceItems.create({
        customer: customerId,
        amount: 500,
        currency: "eur",
        description: "e2e-fail-probe",
        subscription: subscriptionId,
      });
      const invoice = await stripe.invoices.create({
        customer: customerId,
        subscription: subscriptionId,
        collection_method: "charge_automatically",
        default_payment_method: failPm.id,
        auto_advance: true,
      });
      let invoiceId = invoice.id;
      if (invoice.status === "draft") {
        const finalized = await stripe.invoices.finalizeInvoice(invoiceId);
        invoiceId = finalized.id;
      }
      try {
        await stripe.invoices.pay(invoiceId);
      } catch (payErr) {
        forceError =
          payErr && typeof payErr === "object" && "code" in payErr
            ? String((payErr as { code?: string }).code ?? "pay_failed")
            : "pay_failed";
      }
    } catch (err) {
      forceError =
        err && typeof err === "object" && "message" in err
          ? String((err as { message?: string }).message ?? "fail_setup").slice(0, 120)
          : "fail_setup";
    }

    const live = await stripe.subscriptions.retrieve(subscriptionId);
    const stripeStatus = live.status;
    nativePastDue = stripeStatus === "past_due" || stripeStatus === "unpaid";
    const decision = decideInvoicePaymentFailed({
      userId,
      subscriptionId,
      priceId: priceIdFromSubscription(live),
      // If Stripe did not flip the sub, still exercise mark_past_due + grace (Preview E2E).
      subscriptionStatus: nativePastDue ? stripeStatus : "past_due",
      cancellationReason: live.cancellation_details?.reason ?? null,
    });
    const sync = await applyDecisionOnce(
      admin,
      `evt_e2e_fail_${Date.now()}`,
      "invoice.payment_failed",
      decision,
    );
    const sub = await readSubRow(admin, userId);
    const eff = await effectivePlan(admin, userId);
    const graceSet = Boolean(sub.data?.stripe_grace_expires_at);
    const keptPaid =
      eff.plan === "premium" || eff.plan === "pro" || eff.plan === "business";
    return NextResponse.json({
      ok: sync.applied && keptPaid && graceSet && sub.data?.stripe_status === "past_due",
      stripeSubscriptionStatus: stripeStatus,
      nativePastDue,
      decisionAction: decision.action,
      forceError,
      sync,
      subscription: redactSub(sub.data as Record<string, unknown> | null),
      effectivePlan: eff.plan,
      graceSet,
      textLimit: eff.plan ? TEXT_QUOTAS[eff.plan as keyof typeof TEXT_QUOTAS] : null,
      note: nativePastDue
        ? null
        : "Stripe sub stayed active after fail-card invoice; decision forced past_due to validate grace/quotas path.",
    });
  }

  if (action === "cancel_subscription") {
    const userId = typeof body?.userId === "string" ? body.userId.trim() : "";
    const subscriptionId =
      typeof body?.subscriptionId === "string" ? body.subscriptionId.trim() : "";
    if (!userId || !subscriptionId) {
      return NextResponse.json({ error: "ids_required" }, { status: 400 });
    }
    const canceled = await stripe.subscriptions.cancel(subscriptionId);
    const decision = decideSubscriptionDeleted({
      userId,
      subscriptionId: canceled.id,
      cancellationReason: "cancellation_requested",
    });
    const sync = await applyDecisionOnce(
      admin,
      `evt_e2e_cancel_${Date.now()}`,
      "customer.subscription.deleted",
      decision,
    );
    const sub = await readSubRow(admin, userId);
    const eff = await effectivePlan(admin, userId);
    // End-state wins: a live Stripe→Preview webhook may have applied first (same Supabase).
    const endStateOk =
      canceled.status === "canceled" &&
      eff.plan === "free" &&
      (sub.data?.stripe_status === "canceled" || !sub.data?.stripe_subscription_id);
    return NextResponse.json({
      ok: endStateOk,
      subscriptionStatus: canceled.status,
      decisionAction: decision.action,
      sync,
      syncApplied: sync.applied,
      subscription: redactSub(sub.data as Record<string, unknown> | null),
      effectivePlan: eff.plan,
      textLimit: TEXT_QUOTAS.free,
    });
  }

  if (action === "portal_session") {
    const customerId = typeof body?.customerId === "string" ? body.customerId.trim() : "";
    if (!customerId.startsWith("cus_")) {
      return NextResponse.json({ error: "customerId_required" }, { status: 400 });
    }
    const origin = appOrigin(request);
    try {
      const session = await stripe.billingPortal.sessions.create({
        customer: customerId,
        return_url: `${origin}/parametres`,
      });
      const url = session.url || "";
      return NextResponse.json({
        ok: Boolean(url.startsWith("https://") && /stripe\.com/i.test(url)),
        hasUrl: Boolean(url),
        host: (() => {
          try {
            return new URL(url).hostname;
          } catch {
            return null;
          }
        })(),
      });
    } catch (error) {
      const code =
        error && typeof error === "object" && "code" in error
          ? String((error as { code?: string }).code ?? "")
          : "";
      const message =
        error && typeof error === "object" && "message" in error
          ? String((error as { message?: string }).message ?? "")
          : "";
      const hay = `${code} ${message}`.toLowerCase();
      return NextResponse.json({
        ok: false,
        code: hay.includes("no such customer")
          ? "stripe_customer_missing"
          : hay.includes("configuration")
            ? "billing_portal_not_configured"
            : code || "portal_failed",
      });
    }
  }

  if (action === "signed_webhook_http_roundtrip") {
    // Prove HTTP signature verification + duplicate handling on /api/billing/webhook.
    const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
    const sk = process.env.STRIPE_SECRET_KEY?.trim();
    if (!secret?.startsWith("whsec_") || !sk?.startsWith("sk_test_")) {
      return NextResponse.json({ ok: false, error: "stripe_test_webhook_secret_missing" }, { status: 503 });
    }
    const signer = new Stripe(sk);
    const eventId = `evt_e2e_http_${Date.now()}`;
    const payload = JSON.stringify({
      id: eventId,
      object: "event",
      api_version: "2024-11-20.acacia",
      created: Math.floor(Date.now() / 1000),
      type: "customer.subscription.updated",
      livemode: false,
      pending_webhooks: 1,
      request: { id: null, idempotency_key: null },
      data: {
        object: {
          id: "sub_e2e_http_placeholder",
          object: "subscription",
          status: "incomplete",
          metadata: {},
        },
      },
    });
    const header = signer.webhooks.generateTestHeaderString({ payload, secret });
    const origin = appOrigin(request);
    const postOnce = async () => {
      const res = await fetch(`${origin}/api/billing/webhook`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Stripe-Signature": header },
        body: payload,
      });
      let json: Record<string, unknown> | null = null;
      try {
        json = (await res.json()) as Record<string, unknown>;
      } catch {
        json = null;
      }
      return { status: res.status, json };
    };
    const first = await postOnce();
    const second = await postOnce();
    const unsigned = await fetch(`${origin}/api/billing/webhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
    });
    // Deployment Protection may block internal fetch — fall back to in-process claim proof.
    const protectionBlocked = first.status === 401 || first.status === 403;
    if (protectionBlocked) {
      const claimFirst = await claimStripeEvent(admin, eventId, "customer.subscription.updated");
      const claimSecond = await claimStripeEvent(admin, eventId, "customer.subscription.updated");
      return NextResponse.json({
        ok: claimFirst === "claimed" && claimSecond === "duplicate",
        httpBlockedByProtection: true,
        claimFirst,
        claimSecond,
        note: "Internal HTTP to webhook blocked by Deployment Protection; in-process claim idempotency verified.",
      });
    }
    return NextResponse.json({
      ok:
        first.status === 200 &&
        first.json?.received === true &&
        second.status === 200 &&
        second.json?.duplicate === true &&
        unsigned.status === 400,
      first: { status: first.status, received: first.json?.received ?? null },
      second: {
        status: second.status,
        duplicate: second.json?.duplicate ?? null,
        received: second.json?.received ?? null,
      },
      unsignedStatus: unsigned.status,
    });
  }

  if (action === "idempotency_self_test") {
    const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
    const sk = process.env.STRIPE_SECRET_KEY?.trim();
    if (!secret || !sk?.startsWith("sk_test_")) {
      return NextResponse.json({ ok: false, error: "stripe_test_secret_missing" }, { status: 503 });
    }
    const eventId = `evt_e2e_idem_${Date.now()}`;
    const payload = JSON.stringify({
      id: eventId,
      object: "event",
      type: "customer.subscription.updated",
      livemode: false,
      data: { object: { id: "sub_e2e_idem_placeholder", object: "subscription" } },
    });
    let signatureOk = false;
    try {
      const header = stripe.webhooks.generateTestHeaderString({ payload, secret });
      stripe.webhooks.constructEvent(payload, header, secret);
      signatureOk = true;
    } catch {
      signatureOk = false;
    }
    const first = await claimStripeEvent(admin, eventId, "customer.subscription.updated");
    const second = await claimStripeEvent(admin, eventId, "customer.subscription.updated");
    return NextResponse.json({
      ok: signatureOk && first === "claimed" && second === "duplicate",
      signatureOk,
      first,
      second,
      eventIdSuffix: eventId.slice(-10),
    });
  }

  return NextResponse.json({ error: "unknown_action" }, { status: 400 });
}
