import { accountContext } from "@/lib/server/account-source";
import { assertOrgBillingOwner } from "@/lib/server/org-account-guards";
import { createSupabaseAdminClient } from "@/lib/server/supabase-admin";
import { ensureSupabaseAccount } from "@/lib/supabase/ensure-account";
import { appOrigin } from "@/lib/site";
import { billingLog } from "@/lib/billing/webhook-log";
import { readStripeMode } from "@/lib/billing/prices";
import { createStripeClient } from "@/lib/billing/stripe-server";
import {
  EMAIL_UNVERIFIED_ERROR,
  isEmailVerifiedForPaidAction,
} from "@/lib/server/email-verified";
import { NextResponse } from "next/server";
import { isPreviewAiSpendLocked } from "@/lib/ai/runtime";
import { claimIpRateLimit, clientIpFromRequest } from "@/lib/server/ip-rate-limit";

/**
 * Stripe Customer Portal for payment method update (régularisation).
 * Requires STRIPE_SECRET_KEY + an existing stripe_customer_id on the subscription.
 */
export async function POST(request: Request) {
  const ip = clientIpFromRequest(request);
  if (!claimIpRateLimit(`billing:portal:${ip}`, 10, 3600)) {
    return NextResponse.json({ error: "Trop de tentatives. Réessayez plus tard." }, { status: 429 });
  }
  if (isPreviewAiSpendLocked()) {
    return NextResponse.json(
      {
        error:
          "Bêta Preview : aucun paiement n'est demandé. Le portail de facturation reste fermé.",
        code: "preview_portal_disabled",
      },
      { status: 403 },
    );
  }
  const stripe = createStripeClient();
  if (!stripe) {
    return NextResponse.json(
      {
        error:
          "Le portail Stripe test n'est pas configuré sur cet environnement. Aucun montant n'est encaissé.",
        code: "stripe_client_unavailable",
      },
      { status: 503 },
    );
  }

  const context = await accountContext();
  if (context.kind !== "supabase") {
    return NextResponse.json(
      { error: "Connectez-vous pour régulariser votre paiement." },
      { status: 401 },
    );
  }

  const loaded = await ensureSupabaseAccount(context.supabase, context.authUser);
  if ("error" in loaded) {
    return NextResponse.json({ error: loaded.error }, { status: loaded.status });
  }
  if (!isEmailVerifiedForPaidAction(loaded.account)) {
    return NextResponse.json({ error: EMAIL_UNVERIFIED_ERROR }, { status: 403 });
  }
  if (loaded.account.isAdmin) {
    return NextResponse.json(
      { error: "Le mode administrateur n'utilise pas le portail de paiement." },
      { status: 403 },
    );
  }

  const admin = createSupabaseAdminClient();
  // Fail closed: never skip org billing ownership when admin client is unavailable.
  if (!admin) {
    return NextResponse.json(
      { error: "Le portail de paiement n'est pas disponible pour le moment." },
      { status: 503 },
    );
  }
  const billingGate = await assertOrgBillingOwner(admin, context.authUser.id);
  if (!billingGate.ok) {
    return NextResponse.json({ error: billingGate.error }, { status: billingGate.status });
  }

  const { data: subscription, error } = await context.supabase
    .from("subscriptions")
    .select("stripe_customer_id")
    .eq("user_id", context.authUser.id)
    .maybeSingle();

  if (error) {
    return NextResponse.json(
      { error: "Lecture de l'abonnement impossible." },
      { status: 500 },
    );
  }

  const customerId =
    typeof subscription?.stripe_customer_id === "string"
      ? subscription.stripe_customer_id.trim()
      : "";
  if (!customerId) {
    return NextResponse.json(
      { error: "Aucun client Stripe associé à ce compte." },
      { status: 400 },
    );
  }

  const origin = appOrigin(request);

  try {
    const session = await stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: `${origin}/parametres`,
    });
    if (readStripeMode() === "test" && session.livemode) {
      return NextResponse.json(
        { error: "Le portail de paiement n'a pas pu être ouvert." },
        { status: 502 },
      );
    }
    if (!session.url || !session.url.startsWith("https://")) {
      return NextResponse.json(
        { error: "Le portail de paiement n'a pas pu être ouvert." },
        { status: 502 },
      );
    }
    return NextResponse.json({ url: session.url });
  } catch (error) {
    const code =
      error && typeof error === "object" && "code" in error
        ? String((error as { code?: string }).code ?? "")
        : "";
    const type =
      error && typeof error === "object" && "type" in error
        ? String((error as { type?: string }).type ?? "")
        : "";
    const message =
      error && typeof error === "object" && "message" in error
        ? String((error as { message?: string }).message ?? "")
        : "";
    const hay = `${code} ${type} ${message}`.toLowerCase();
    const safeHint = hay.includes("no such customer")
      ? "stripe_customer_missing"
      : code === "resource_missing"
        ? "stripe_resource_missing"
        : code || type || "stripe_portal_create_failed";
    billingLog("error", "portal_session_create_failed", {
      code: code || null,
      type: type || null,
      hint: safeHint,
      customerPrefix: customerId.slice(0, 8),
    });
    return NextResponse.json(
      {
        error:
          safeHint === "stripe_customer_missing"
            ? "Aucun client Stripe valide associé à ce compte. Choisissez une offre pour en créer un."
            : "Le portail de paiement n'a pas pu être ouvert.",
        code: safeHint,
      },
      { status: safeHint === "stripe_customer_missing" ? 400 : 502 },
    );
  }
}
