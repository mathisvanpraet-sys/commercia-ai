import { accountContext } from "@/lib/server/account-source";
import { ensureSupabaseAccount } from "@/lib/supabase/ensure-account";
import { appOrigin } from "@/lib/site";
import { NextResponse } from "next/server";

const prices = {
  premium: process.env.STRIPE_PRICE_PREMIUM,
  pro: process.env.STRIPE_PRICE_PRO,
  business: process.env.STRIPE_PRICE_BUSINESS,
} as const;

export async function POST(request: Request) {
  const secret = process.env.STRIPE_SECRET_KEY?.trim();
  if (!secret || !process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
    return NextResponse.json(
      { error: "Le paiement n'est pas encore activé. Aucun montant n'est encaissé." },
      { status: 503 }
    );
  }

  const context = await accountContext();
  if (context.kind !== "supabase" || !context.authUser.email) {
    return NextResponse.json({ error: "Connectez-vous avec un compte Supabase pour choisir une offre." }, { status: 401 });
  }

  const loaded = await ensureSupabaseAccount(context.supabase, context.authUser);
  if ("account" in loaded && loaded.account.isAdmin) {
    return NextResponse.json(
      {
        error:
          "Le mode administrateur utilise un quota de test séparé. Aucun paiement n'est déclenché.",
      },
      { status: 403 }
    );
  }

  const body = await request.json().catch(() => null);
  const plan = body?.plan === "premium" || body?.plan === "pro" || body?.plan === "business" ? body.plan : null;
  const price = plan === "premium" ? prices.premium : plan === "pro" ? prices.pro : plan === "business" ? prices.business : undefined;
  if (!plan || !price) {
    return NextResponse.json({ error: "Offre payante inconnue." }, { status: 400 });
  }

  const origin = appOrigin(request);
  const params = new URLSearchParams({
    mode: "subscription",
    "line_items[0][price]": price,
    "line_items[0][quantity]": "1",
    success_url: `${origin}/parametres?paiement=ok`,
    cancel_url: `${origin}/tarifs?paiement=annule`,
    customer_email: context.authUser.email,
    "metadata[user_id]": context.authUser.id,
    "metadata[plan]": plan,
    "subscription_data[metadata][user_id]": context.authUser.id,
    "subscription_data[metadata][plan]": plan,
  });
  const response = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: params,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || typeof data.url !== "string") {
    return NextResponse.json({ error: "La page de paiement n'a pas pu être ouverte." }, { status: 502 });
  }
  return NextResponse.json({ url: data.url });
}
