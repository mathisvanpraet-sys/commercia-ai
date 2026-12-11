import { createHmac, timingSafeEqual } from "crypto";
import { createSupabaseAdminClient } from "@/lib/server/supabase-admin";
import { NextResponse } from "next/server";

type StripeEvent = {
  type?: string;
  data?: { object?: { metadata?: { user_id?: string; plan?: string } } };
};

function stripeSignature(payload: string, secret: string, header: string) {
  const parts = Object.fromEntries(header.split(",").map((part) => part.split("=") as [string, string]));
  const timestamp = parts.t;
  const signature = parts.v1;
  if (!timestamp || !signature) return false;
  const expected = createHmac("sha256", secret).update(`${timestamp}.${payload}`).digest("hex");
  const left = Buffer.from(signature);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  const admin = createSupabaseAdminClient();
  if (!secret || !admin) {
    return NextResponse.json({ error: "Le paiement n'est pas encore activé." }, { status: 503 });
  }

  const payload = await request.text();
  const header = request.headers.get("stripe-signature") ?? "";
  if (!stripeSignature(payload, secret, header)) {
    return NextResponse.json({ error: "Signature de paiement invalide." }, { status: 400 });
  }

  let event: StripeEvent;
  try {
    event = JSON.parse(payload) as StripeEvent;
  } catch {
    return NextResponse.json({ error: "Paiement illisible." }, { status: 400 });
  }

  const metadata = event.data?.object?.metadata;
  const userId = metadata?.user_id;
  const plan = metadata?.plan;
  const paid = event.type === "checkout.session.completed" || event.type === "invoice.paid";
  const ended = event.type === "customer.subscription.deleted";
  const nextPlan = ended ? "free" : paid && (plan === "premium" || plan === "pro" || plan === "business") ? plan : null;
  if (!userId || !nextPlan) return NextResponse.json({ received: true });

  const { error } = await admin.rpc("set_plan", { p_user_id: userId, p_plan: nextPlan });
  if (error) return NextResponse.json({ error: "L'offre n'a pas pu être mise à jour." }, { status: 500 });
  return NextResponse.json({ received: true });
}
