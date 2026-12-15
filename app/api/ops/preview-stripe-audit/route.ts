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

  const { data: sub, error: subErr } = await admin
    .from("subscriptions")
    .select(
      "user_id, plan, stripe_status, stripe_subscription_id, stripe_customer_id, stripe_grace_expires_at, updated_at",
    )
    .eq("user_id", AUDIT_USER)
    .maybeSingle();

  const { data: events, error: evErr } = await admin
    .from("stripe_events")
    .select("event_id, event_type, received_at")
    .order("received_at", { ascending: false })
    .limit(25);

  const { data: effective, error: effErr } = await admin.rpc("effective_subscription_plan", {
    p_user_id: AUDIT_USER,
  });

  const counts = new Map<string, number>();
  for (const e of events || []) {
    counts.set(e.event_id, (counts.get(e.event_id) || 0) + 1);
  }
  const duplicates = [...counts.entries()].filter(([, n]) => n > 1).map(([id]) => id);

  return NextResponse.json({
    ok: !subErr && !evErr,
    host: PREVIEW_HOST,
    subscription: sub
      ? {
          user_id: sub.user_id,
          plan: sub.plan,
          stripe_status: sub.stripe_status,
          sub_id_cleared: !sub.stripe_subscription_id,
          customer_cleared: !sub.stripe_customer_id,
          stripe_grace_expires_at: sub.stripe_grace_expires_at,
          updated_at: sub.updated_at,
        }
      : null,
    subscriptionError: subErr?.message ?? null,
    effectivePlan: effective ?? null,
    effectiveError: effErr?.message ?? null,
    recentEvents: (events || []).map((e) => ({
      event_id: e.event_id,
      event_type: e.event_type,
      received_at: e.received_at,
    })),
    eventsError: evErr?.message ?? null,
    duplicateEventIds: duplicates,
    checks: {
      planFree: sub?.plan === "free",
      statusCanceled: sub?.stripe_status === "canceled",
      subCleared: !sub?.stripe_subscription_id,
      customerCleared: !sub?.stripe_customer_id,
      graceNull: sub?.stripe_grace_expires_at == null,
      effectiveFree: effective === "free",
      noDuplicates: duplicates.length === 0,
      hasDeletedEvent: (events || []).some((e) =>
        String(e.event_type).includes("subscription.deleted"),
      ),
    },
    note: "Readonly verify equivalent to verify-stripe-audit-preview-readonly.sql (via PostgREST).",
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
