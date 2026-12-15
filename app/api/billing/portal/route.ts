import { accountContext } from "@/lib/server/account-source";
import { assertOrgBillingOwner } from "@/lib/server/org-account-guards";
import { createSupabaseAdminClient } from "@/lib/server/supabase-admin";
import { ensureSupabaseAccount } from "@/lib/supabase/ensure-account";
import { appOrigin } from "@/lib/site";
import { createStripeClient } from "@/lib/billing/stripe-server";
import { NextResponse } from "next/server";

/**
 * Stripe Customer Portal for payment method update (régularisation).
 * Requires STRIPE_SECRET_KEY + an existing stripe_customer_id on the subscription.
 */
export async function POST(request: Request) {
  const stripe = createStripeClient();
  if (!stripe) {
    return NextResponse.json(
      { error: "Le portail de paiement n'est pas encore activé." },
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
    if (!session.url || !session.url.startsWith("https://")) {
      return NextResponse.json(
        { error: "Le portail de paiement n'a pas pu être ouvert." },
        { status: 502 },
      );
    }
    return NextResponse.json({ url: session.url });
  } catch {
    return NextResponse.json(
      { error: "Le portail de paiement n'a pas pu être ouvert." },
      { status: 502 },
    );
  }
}
