import { authorizeCronRequest } from "@/lib/billing/cron-auth";
import { auditStripeEnv } from "@/lib/ops/stripe-env-audit";
import { NextResponse } from "next/server";

/**
 * Read-only Stripe mode/key-kind audit. GET only — no writes, no secret values.
 * Auth: Authorization Bearer CRON_SECRET (same as expire-graces / supabase-env).
 * Unauthorized callers receive only a generic 401 — no config probe flags.
 * Authorized 200 returns the Stripe kind audit only.
 */
export async function GET(request: Request) {
  if (!authorizeCronRequest(request)) {
    return NextResponse.json({ error: "Non autorisé." }, { status: 401 });
  }

  const audit = auditStripeEnv();

  return NextResponse.json({
    ok: audit.clientReady && audit.stripeModeEffective === "test",
    previewSafeForTestCheckout: audit.previewSafeForTestCheckout,
    audit,
    guidance:
      audit.risk === "preview_has_live_secret"
        ? "Vercel → Settings → Environment Variables → STRIPE_SECRET_KEY scoped Preview only → set sk_test_ → Redeploy stripe-test. Do not edit Production."
        : audit.clientReady
          ? "Stripe client ready for TEST mode."
          : "See audit.notes — fix Preview env then Redeploy.",
  });
}

export async function POST() {
  return NextResponse.json({ error: "Méthode non autorisée." }, { status: 405 });
}
