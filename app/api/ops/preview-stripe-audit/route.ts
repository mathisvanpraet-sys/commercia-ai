import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/server/supabase-admin";
import { authorizeCronRequest } from "@/lib/billing/cron-auth";
import { claimIpRateLimit, clientIpFromRequest } from "@/lib/server/ip-rate-limit";

/**
 * Preview-only Stripe audit helpers (read + disposable user create).
 * Auth: CRON_SECRET Bearer OR Preview deploy (SSO/deployment protection already gates public access).
 * Never enabled outside VERCEL_ENV=preview + Preview Supabase host.
 * Does not run arbitrary SQL / DDL.
 */
const PREVIEW_HOST = "livffvwtlwlyrfqetbwz.supabase.co";
const AUDIT_USER = "790dbf32-fde6-49fd-8252-567b465100c7";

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

function authorizePreviewAudit(request: Request): boolean {
  if (authorizeCronRequest(request)) return true;
  // Team access to Preview is already constrained by Vercel Deployment Protection.
  return (process.env.VERCEL_ENV || "").trim() === "preview";
}

export async function GET(request: Request) {
  const blocked = previewOnly();
  if (blocked) return blocked;
  if (!authorizePreviewAudit(request)) {
    return NextResponse.json({ error: "Non autorisé." }, { status: 401 });
  }

  const ip = clientIpFromRequest(request);
  if (!claimIpRateLimit(`ops:preview-stripe-audit:get:${ip}`, 30, 3600)) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "admin_unavailable" }, { status: 503 });
  }

  const { data: effective, error: effErr } = await admin.rpc("effective_subscription_plan", {
    p_user_id: AUDIT_USER,
  });

  // Prefer security-definer audit RPCs when present; fall back to table select.
  let sub: Record<string, unknown> | null = null;
  let subErr: string | null = null;
  const auditSub = await admin.rpc("audit_stripe_subscription_row", { p_user_id: AUDIT_USER });
  if (!auditSub.error && auditSub.data) {
    sub = auditSub.data as Record<string, unknown>;
  } else {
    const direct = await admin
      .from("subscriptions")
      .select(
        "user_id, plan, stripe_status, stripe_subscription_id, stripe_customer_id, stripe_grace_expires_at, updated_at",
      )
      .eq("user_id", AUDIT_USER)
      .maybeSingle();
    if (direct.error) subErr = direct.error.message;
    else if (direct.data) {
      sub = {
        user_id: direct.data.user_id,
        plan: direct.data.plan,
        stripe_status: direct.data.stripe_status,
        sub_id_cleared: !direct.data.stripe_subscription_id,
        customer_cleared: !direct.data.stripe_customer_id,
        stripe_grace_expires_at: direct.data.stripe_grace_expires_at,
        updated_at: direct.data.updated_at,
      };
    }
    if (auditSub.error) {
      subErr = subErr
        ? `${subErr}; rpc:${auditSub.error.message}`
        : `rpc:${auditSub.error.message}`;
    }
  }

  let events: Array<{ event_id: string; event_type: string; claimed_at?: string }> = [];
  let evErr: string | null = null;
  const auditEv = await admin.rpc("audit_stripe_events_recent", { p_limit: 25 });
  if (!auditEv.error && Array.isArray(auditEv.data)) {
    events = auditEv.data as typeof events;
  } else {
    const direct = await admin
      .from("stripe_events")
      .select("event_id, event_type, claimed_at")
      .order("claimed_at", { ascending: false })
      .limit(25);
    if (direct.error) evErr = direct.error.message;
    else events = (direct.data || []) as typeof events;
    if (auditEv.error) {
      evErr = evErr ? `${evErr}; rpc:${auditEv.error.message}` : `rpc:${auditEv.error.message}`;
    }
  }

  const counts = new Map<string, number>();
  for (const e of events) {
    counts.set(e.event_id, (counts.get(e.event_id) || 0) + 1);
  }
  const duplicates = [...counts.entries()].filter(([, n]) => n > 1).map(([id]) => id);

  const plan = typeof sub?.plan === "string" ? sub.plan : null;
  const stripeStatus = typeof sub?.stripe_status === "string" ? sub.stripe_status : null;

  return NextResponse.json({
    ok: Boolean(sub) && !effErr,
    host: PREVIEW_HOST,
    subscription: sub,
    subscriptionError: subErr,
    effectivePlan: effective ?? null,
    effectiveError: effErr?.message ?? null,
    recentEvents: events,
    eventsError: evErr,
    duplicateEventIds: duplicates,
    checks: {
      planFree: plan === "free",
      statusCanceled: stripeStatus === "canceled",
      subCleared: sub?.sub_id_cleared === true,
      customerCleared: sub?.customer_cleared === true,
      graceNull: sub?.stripe_grace_expires_at == null,
      effectiveFree: effective === "free",
      noDuplicates: duplicates.length === 0,
      hasDeletedEvent: events.some((e) => String(e.event_type).includes("subscription.deleted")),
    },
    note: "Readonly verify equivalent to verify-stripe-audit-preview-readonly.sql (RPC-first).",
  });
}

export async function POST(request: Request) {
  const blocked = previewOnly();
  if (blocked) return blocked;
  if (!authorizePreviewAudit(request)) {
    return NextResponse.json({ error: "Non autorisé." }, { status: 401 });
  }

  const ip = clientIpFromRequest(request);
  if (!claimIpRateLimit(`ops:preview-stripe-audit:post:${ip}`, 10, 3600)) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "admin_unavailable" }, { status: 503 });
  }

  const body = await request.json().catch(() => null);
  if (body?.action === "idempotency_self_test") {
    // Synthetic signed webhook against this same deployment (Stripe TEST secret).
    const Stripe = (await import("stripe")).default;
    const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
    const sk = process.env.STRIPE_SECRET_KEY?.trim();
    if (!secret || !sk?.startsWith("sk_test_")) {
      return NextResponse.json({ ok: false, error: "stripe_test_secret_missing" }, { status: 503 });
    }
    const stripe = new Stripe(sk);
    const eventId = `evt_audit_idem_${Date.now()}`;
    const payload = JSON.stringify({
      id: eventId,
      object: "event",
      type: "customer.subscription.updated",
      livemode: false,
      data: {
        object: {
          id: "sub_audit_idem_placeholder",
          object: "subscription",
          status: "canceled",
          metadata: { user_id: AUDIT_USER },
          cancellation_details: { reason: "cancellation_requested" },
          items: { data: [] },
        },
      },
    });
    const header = stripe.webhooks.generateTestHeaderString({ payload, secret });
    const origin = new URL(request.url).origin;
    const first = await fetch(`${origin}/api/billing/webhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Stripe-Signature": header },
      body: payload,
    });
    const firstJson = await first.json().catch(() => ({}));
    const second = await fetch(`${origin}/api/billing/webhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Stripe-Signature": header },
      body: payload,
    });
    const secondJson = await second.json().catch(() => ({}));
    return NextResponse.json({
      ok:
        first.status === 200 &&
        second.status === 200 &&
        secondJson?.duplicate === true,
      eventId,
      first: { status: first.status, body: firstJson },
      second: { status: second.status, body: secondJson },
    });
  }

  if (body?.action !== "create_cross_user") {
    return NextResponse.json({ error: "unknown_action" }, { status: 400 });
  }

  const stamp = Date.now();
  const email =
    typeof body?.email === "string" && body.email.includes("@")
      ? String(body.email).trim().toLowerCase()
      : `cmai.xuser.${stamp}@example.com`;
  const password =
    typeof body?.password === "string" && body.password.length >= 10
      ? body.password
      : `TmpAudit!${stamp.toString(36)}Aa1`;

  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { name: "Cross User Audit" },
  });

  if (error || !data.user) {
    return NextResponse.json(
      {
        ok: false,
        error: error?.message ?? "create_failed",
        code: error?.code ?? null,
      },
      { status: 400 },
    );
  }

  const { data: sub } = await admin
    .from("subscriptions")
    .select("user_id, plan, stripe_status")
    .eq("user_id", data.user.id)
    .maybeSingle();

  return NextResponse.json({
    ok: true,
    userId: data.user.id,
    email,
    password,
    emailConfirmed: Boolean(data.user.email_confirmed_at),
    subscription: sub,
    note: "Disposable Preview user for cross-user billing tests only.",
  });
}
