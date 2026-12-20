import { accountContext } from "@/lib/server/account-source";
import { assertOrgBillingOwner } from "@/lib/server/org-account-guards";
import { createSupabaseAdminClient } from "@/lib/server/supabase-admin";
import { ensureSupabaseAccount } from "@/lib/supabase/ensure-account";
import { appOrigin } from "@/lib/site";
import { billingLog } from "@/lib/billing/webhook-log";
import { createStripeClient } from "@/lib/billing/stripe-server";
import { priceIdForPlan, readStripeMode, readStripePriceMap, type PaidPlanId } from "@/lib/billing/prices";
import {
  EMAIL_UNVERIFIED_ERROR,
  isEmailVerifiedForPaidAction,
} from "@/lib/server/email-verified";
import { isPreviewAiSpendLocked } from "@/lib/ai/runtime";
import { claimIpRateLimit, clientIpFromRequest } from "@/lib/server/ip-rate-limit";
import { NextResponse } from "next/server";

const OPEN_STRIPE_STATUSES = new Set([
  "active",
  "trialing",
  "past_due",
  "unpaid",
  "incomplete",
  "paused",
]);

export async function POST(request: Request) {
  const ip = clientIpFromRequest(request);
  if (!claimIpRateLimit(`billing:checkout:${ip}`, 10, 3600)) {
    return NextResponse.json({ error: "Trop de tentatives. Réessayez plus tard." }, { status: 429 });
  }
  if (isPreviewAiSpendLocked()) {
    return NextResponse.json(
      {
        error:
          "Bêta Preview : aucun paiement n'est demandé. Consultez les formules sans souscrire.",
        code: "preview_checkout_disabled",
      },
      { status: 403 },
    );
  }
  const stripe = createStripeClient();
  if (!stripe) {
    return NextResponse.json(
      {
        error:
          "Le paiement Stripe test n'est pas configuré sur cet environnement. Aucun montant n'est encaissé.",
        code: "stripe_client_unavailable",
      },
      { status: 503 },
    );
  }
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
    return NextResponse.json(
      {
        error: "La facturation n'est pas disponible pour le moment.",
        code: "billing_admin_unavailable",
      },
      { status: 503 },
    );
  }

  const prices = readStripePriceMap();
  if (!prices) {
    return NextResponse.json(
      {
        error: "Les tarifs Stripe ne sont pas configurés.",
        code: "stripe_prices_incomplete",
      },
      { status: 503 },
    );
  }

  const context = await accountContext();
  if (context.kind !== "supabase" || !context.authUser.email) {
    return NextResponse.json(
      { error: "Connectez-vous avec un compte Supabase pour choisir une offre." },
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
      {
        error:
          "Le mode administrateur utilise un quota de test séparé. Aucun paiement n'est déclenché.",
      },
      { status: 403 },
    );
  }

  const admin = createSupabaseAdminClient();
  // Fail closed: never skip org billing ownership when admin client is unavailable.
  if (!admin) {
    return NextResponse.json(
      {
        error: "La facturation n'est pas disponible pour le moment.",
        code: "billing_admin_unavailable",
      },
      { status: 503 },
    );
  }
  const billingGate = await assertOrgBillingOwner(admin, context.authUser.id);
  if (!billingGate.ok) {
    return NextResponse.json({ error: billingGate.error }, { status: billingGate.status });
  }

  const body = await request.json().catch(() => null);
  const plan: PaidPlanId | null =
    body?.plan === "premium" || body?.plan === "pro" || body?.plan === "business"
      ? body.plan
      : null;
  if (!plan) {
    return NextResponse.json({ error: "Offre payante inconnue." }, { status: 400 });
  }

  const { data: subscription, error: subError } = await context.supabase
    .from("subscriptions")
    .select("stripe_customer_id, stripe_subscription_id, stripe_status, plan")
    .eq("user_id", context.authUser.id)
    .maybeSingle();

  if (subError) {
    return NextResponse.json(
      { error: "Lecture de l'abonnement impossible." },
      { status: 500 },
    );
  }

  const existingSubId =
    typeof subscription?.stripe_subscription_id === "string"
      ? subscription.stripe_subscription_id.trim()
      : "";

  if (existingSubId) {
    try {
      const live = await stripe.subscriptions.retrieve(existingSubId);
      if (OPEN_STRIPE_STATUSES.has(live.status)) {
        return NextResponse.json(
          {
            error:
              "Un abonnement est déjà en cours. Utilisez le portail client pour le gérer, changer d'offre ou régulariser le paiement.",
            usePortal: true,
          },
          { status: 409 },
        );
      }
    } catch (error) {
      const code =
        error && typeof error === "object" && "code" in error
          ? String((error as { code?: string }).code ?? "")
          : "";
      if (code !== "resource_missing") {
        billingLog("warn", "checkout_subscription_lookup_failed", {
          code,
          plan,
        });
        return NextResponse.json(
          {
            error:
              "Impossible de vérifier l'abonnement en cours. Réessayez, ou ouvrez le portail client.",
            usePortal: true,
          },
          { status: 503 },
        );
      }
    }
  }

  const price = priceIdForPlan(plan, prices);
  const origin = appOrigin(request);
  const existingCustomerId =
    typeof subscription?.stripe_customer_id === "string"
      ? subscription.stripe_customer_id.trim()
      : "";

  const buildCheckoutParams = (customerMode: "existing" | "email") => ({
    mode: "subscription" as const,
    line_items: [{ price, quantity: 1 }],
    success_url: `${origin}/parametres?paiement=ok`,
    cancel_url: `${origin}/tarifs?paiement=annule`,
    ...(customerMode === "existing" && existingCustomerId
      ? { customer: existingCustomerId }
      : { customer_email: context.authUser.email }),
    client_reference_id: context.authUser.id,
    metadata: {
      user_id: context.authUser.id,
      plan,
    },
    subscription_data: {
      metadata: {
        user_id: context.authUser.id,
        plan,
      },
    },
  });

  try {
    let session;
    try {
      session = await stripe.checkout.sessions.create(
        buildCheckoutParams(existingCustomerId ? "existing" : "email"),
        {
          // ~30s de-dupe for double-clicks; longer windows reused expired Checkout sessions.
          idempotencyKey: `checkout:${context.authUser.id}:${plan}:${Math.floor(Date.now() / 30_000)}`,
        },
      );
    } catch (firstError) {
      // Stale Stripe customer IDs (mode/account drift) → retry with email only.
      const firstMessage =
        firstError && typeof firstError === "object" && "message" in firstError
          ? String((firstError as { message?: string }).message ?? "").toLowerCase()
          : "";
      const firstCode =
        firstError && typeof firstError === "object" && "code" in firstError
          ? String((firstError as { code?: string }).code ?? "")
          : "";
      if (
        existingCustomerId &&
        (firstMessage.includes("no such customer") || firstCode === "resource_missing")
      ) {
        billingLog("warn", "checkout_retry_without_stale_customer", {
          plan,
          customerPrefix: existingCustomerId.slice(0, 8),
        });
        session = await stripe.checkout.sessions.create(buildCheckoutParams("email"), {
          idempotencyKey: `checkout:${context.authUser.id}:${plan}:email:${Math.floor(Date.now() / 30_000)}`,
        });
      } else {
        throw firstError;
      }
    }

    if (readStripeMode() === "test" && session.livemode) {
      return NextResponse.json(
        { error: "La page de paiement n'a pas pu être ouverte." },
        { status: 502 },
      );
    }
    if (!session.url || !session.url.startsWith("https://")) {
      return NextResponse.json(
        { error: "La page de paiement n'a pas pu être ouverte." },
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
    // Safe diagnostics only: Stripe public error codes/types, never secret material.
    const hay = `${code} ${type} ${message}`.toLowerCase();
    const safeHint = hay.includes("no such customer") || hay.includes("no such cus_")
      ? "stripe_customer_missing"
      : hay.includes("no such price")
        ? "stripe_price_missing"
        : code === "resource_missing"
          ? "stripe_resource_missing"
          : hay.includes("idempotency")
            ? "stripe_idempotency_conflict"
            : hay.includes("api_key") || hay.includes("invalid api key")
              ? "stripe_api_key_invalid"
              : hay.includes("test mode") || hay.includes("live mode")
                ? "stripe_mode_mismatch"
                : type === "StripeInvalidRequestError" || type === "invalid_request_error"
                  ? "stripe_invalid_request"
                  : code || type || "stripe_session_create_failed";
    billingLog("error", "checkout_session_create_failed", {
      code: code || null,
      type: type || null,
      plan,
      hint: safeHint,
      pricePrefix: price?.slice(0, 12) || null,
      usedExistingCustomer: Boolean(existingCustomerId),
      // Safe Stripe public param hint only (e.g. "price", "customer") — never raw IDs.
      param:
        error && typeof error === "object" && "param" in error
          ? String((error as { param?: string }).param ?? "").slice(0, 40) || null
          : null,
    });
    return NextResponse.json(
      {
        error: "La page de paiement n'a pas pu être ouverte.",
        code: safeHint,
      },
      { status: 502 },
    );
  }
}
