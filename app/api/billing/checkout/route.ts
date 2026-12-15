import { accountContext } from "@/lib/server/account-source";
import { assertOrgBillingOwner } from "@/lib/server/org-account-guards";
import { createSupabaseAdminClient } from "@/lib/server/supabase-admin";
import { ensureSupabaseAccount } from "@/lib/supabase/ensure-account";
import { appOrigin } from "@/lib/site";
import { createStripeClient } from "@/lib/billing/stripe-server";
import { priceIdForPlan, readStripePriceMap, type PaidPlanId } from "@/lib/billing/prices";
import { NextResponse } from "next/server";

// paused is intentionally excluded: paused must not block a new Checkout after entitlements drop to free.
const ACTIVE_LIKE = new Set(["active", "trialing", "past_due", "unpaid"]);

export async function POST(request: Request) {
  const stripe = createStripeClient();
  if (!stripe || !process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
    return NextResponse.json(
      { error: "Le paiement n'est pas encore activé. Aucun montant n'est encaissé." },
      { status: 503 },
    );
  }

  const prices = readStripePriceMap();
  if (!prices) {
    return NextResponse.json(
      { error: "Les tarifs Stripe ne sont pas configurés." },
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
      { error: "La facturation n'est pas disponible pour le moment." },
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

  const existingStatus = (subscription?.stripe_status ?? "").trim().toLowerCase();
  const existingSubId =
    typeof subscription?.stripe_subscription_id === "string"
      ? subscription.stripe_subscription_id.trim()
      : "";
  // Prevent a second Checkout Session while an open subscription exists (double-pay risk).
  // Plan changes / payment method updates go through the Customer Portal.
  if (existingSubId && ACTIVE_LIKE.has(existingStatus)) {
    return NextResponse.json(
      {
        error:
          "Un abonnement est déjà actif ou en période de grâce. Utilisez le portail client pour le gérer ou changer d'offre.",
        usePortal: true,
      },
      { status: 409 },
    );
  }

  const price = priceIdForPlan(plan, prices);
  const origin = appOrigin(request);
  const existingCustomerId =
    typeof subscription?.stripe_customer_id === "string"
      ? subscription.stripe_customer_id.trim()
      : "";

  try {
    const session = await stripe.checkout.sessions.create(
      {
        mode: "subscription",
        line_items: [{ price, quantity: 1 }],
        success_url: `${origin}/parametres?paiement=ok`,
        cancel_url: `${origin}/tarifs?paiement=annule`,
        ...(existingCustomerId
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
      },
      {
        // Soft de-dupe for double-clicks within the same UTC day / plan.
        idempotencyKey: `checkout:${context.authUser.id}:${plan}:${new Date()
          .toISOString()
          .slice(0, 10)}`,
      },
    );

    if (!session.url || !session.url.startsWith("https://")) {
      return NextResponse.json(
        { error: "La page de paiement n'a pas pu être ouverte." },
        { status: 502 },
      );
    }
    return NextResponse.json({ url: session.url });
  } catch {
    return NextResponse.json(
      { error: "La page de paiement n'a pas pu être ouverte." },
      { status: 502 },
    );
  }
}
