import { accountContext } from "@/lib/server/account-source";
import { ensureSupabaseAccount } from "@/lib/supabase/ensure-account";
import { appOrigin } from "@/lib/site";
import { createStripeClient } from "@/lib/billing/stripe-server";
import { priceIdForPlan, readStripePriceMap, type PaidPlanId } from "@/lib/billing/prices";
import { NextResponse } from "next/server";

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
  if ("account" in loaded && loaded.account.isAdmin) {
    return NextResponse.json(
      {
        error:
          "Le mode administrateur utilise un quota de test séparé. Aucun paiement n'est déclenché.",
      },
      { status: 403 },
    );
  }

  const body = await request.json().catch(() => null);
  const plan: PaidPlanId | null =
    body?.plan === "premium" || body?.plan === "pro" || body?.plan === "business"
      ? body.plan
      : null;
  if (!plan) {
    return NextResponse.json({ error: "Offre payante inconnue." }, { status: 400 });
  }

  const price = priceIdForPlan(plan, prices);
  const origin = appOrigin(request);

  try {
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price, quantity: 1 }],
      success_url: `${origin}/parametres?paiement=ok`,
      cancel_url: `${origin}/tarifs?paiement=annule`,
      customer_email: context.authUser.email,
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
