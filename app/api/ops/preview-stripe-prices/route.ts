import { NextResponse } from "next/server";
import { authorizeCronRequest } from "@/lib/billing/cron-auth";
import { createStripeClient } from "@/lib/billing/stripe-server";
import { readStripePriceMap } from "@/lib/billing/prices";
import { claimIpRateLimit, clientIpFromRequest } from "@/lib/server/ip-rate-limit";
import type Stripe from "stripe";

/**
 * Preview-only: verify / ensure Stripe TEST prices match the runtime secret key.
 * Never enabled outside VERCEL_ENV=preview + Preview Supabase host.
 * Does not print secret keys. Price IDs are returned (not secrets).
 */
const PREVIEW_HOST = "livffvwtlwlyrfqetbwz.supabase.co";

const PLANS = [
  {
    env: "STRIPE_PRICE_PREMIUM" as const,
    productName: "Commercia AI Premium",
    amount: 5990,
    lookup: "commercia_premium_monthly_eur",
    nickname: "premium_monthly",
  },
  {
    env: "STRIPE_PRICE_PRO" as const,
    productName: "Commercia AI Pro",
    amount: 14990,
    lookup: "commercia_pro_monthly_eur",
    nickname: "pro_monthly",
  },
  {
    env: "STRIPE_PRICE_BUSINESS" as const,
    productName: "Commercia AI Business",
    amount: 29990,
    lookup: "commercia_business_monthly_eur",
    nickname: "business_monthly",
  },
];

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

function authorizePreview(request: Request): boolean {
  if (authorizeCronRequest(request)) return true;
  return (process.env.VERCEL_ENV || "").trim() === "preview";
}

async function probeConfiguredPrices(stripe: Stripe) {
  const map = readStripePriceMap();
  if (!map) {
    return { configured: false as const, prices: null };
  }
  const rows = [] as Array<{
    plan: keyof typeof map;
    idPrefix: string;
    ok: boolean;
    active: boolean | null;
    reason: string | null;
  }>;
  for (const plan of ["premium", "pro", "business"] as const) {
    const id = map[plan];
    try {
      const price = await stripe.prices.retrieve(id);
      rows.push({
        plan,
        idPrefix: id.slice(0, 12),
        ok: true,
        active: price.active,
        reason: null,
      });
    } catch (error) {
      const code =
        error && typeof error === "object" && "code" in error
          ? String((error as { code?: string }).code ?? "")
          : "error";
      rows.push({
        plan,
        idPrefix: id.slice(0, 12),
        ok: false,
        active: null,
        reason: code || "error",
      });
    }
  }
  return { configured: true as const, prices: rows, allOk: rows.every((r) => r.ok) };
}

async function findOrCreatePrice(
  stripe: Stripe,
  plan: (typeof PLANS)[number],
): Promise<{ priceId: string; created: boolean; productId: string }> {
  const byLookup = await stripe.prices.list({
    lookup_keys: [plan.lookup],
    active: true,
    limit: 1,
  });
  if (byLookup.data[0]) {
    return {
      priceId: byLookup.data[0].id,
      productId: String(byLookup.data[0].product),
      created: false,
    };
  }

  const products = await stripe.products.search({
    query: `name:'${plan.productName.replace(/'/g, "\\'")}' AND active:'true'`,
    limit: 5,
  });
  let product = products.data[0] || null;
  if (!product) {
    product = await stripe.products.create({
      name: plan.productName,
      metadata: { commercia_plan: plan.env.replace("STRIPE_PRICE_", "").toLowerCase() },
    });
  }

  const prices = await stripe.prices.list({ product: product.id, active: true, limit: 20 });
  const match = prices.data.find(
    (p) =>
      p.currency === "eur" &&
      p.unit_amount === plan.amount &&
      p.recurring?.interval === "month" &&
      p.type === "recurring",
  );
  if (match) {
    if (!match.lookup_key) {
      try {
        await stripe.prices.update(match.id, { lookup_key: plan.lookup });
      } catch {
        /* ignore */
      }
    }
    return { priceId: match.id, productId: product.id, created: false };
  }

  const created = await stripe.prices.create({
    product: product.id,
    currency: "eur",
    unit_amount: plan.amount,
    recurring: { interval: "month" },
    nickname: plan.nickname,
    lookup_key: plan.lookup,
    metadata: { commercia_env: plan.env },
  });
  return { priceId: created.id, productId: product.id, created: true };
}

export async function GET(request: Request) {
  const blocked = previewOnly();
  if (blocked) return blocked;
  if (!authorizePreview(request)) {
    return NextResponse.json({ error: "Non autorisé." }, { status: 401 });
  }

  const ip = clientIpFromRequest(request);
  if (!claimIpRateLimit(`ops:preview-stripe-prices:get:${ip}`, 20, 3600)) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  const stripe = createStripeClient();
  if (!stripe) {
    return NextResponse.json(
      { ok: false, error: "stripe_client_unavailable", modeForced: "test" },
      { status: 503 },
    );
  }

  const probe = await probeConfiguredPrices(stripe);
  return NextResponse.json({
    ok: probe.configured ? Boolean(probe.allOk) : false,
    action: "probe",
    probe,
  });
}

export async function POST(request: Request) {
  const blocked = previewOnly();
  if (blocked) return blocked;
  if (!authorizePreview(request)) {
    return NextResponse.json({ error: "Non autorisé." }, { status: 401 });
  }

  const ip = clientIpFromRequest(request);
  if (!claimIpRateLimit(`ops:preview-stripe-prices:post:${ip}`, 5, 3600)) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  const stripe = createStripeClient();
  if (!stripe) {
    return NextResponse.json(
      { ok: false, error: "stripe_client_unavailable", modeForced: "test" },
      { status: 503 },
    );
  }

  const body = await request.json().catch(() => ({}));
  const ensure = body?.ensure === true;

  const before = await probeConfiguredPrices(stripe);
  if (before.configured && before.allOk && !ensure) {
    return NextResponse.json({
      ok: true,
      action: "already_valid",
      prices: before.prices,
      note: "Configured STRIPE_PRICE_* resolve on this Stripe TEST account.",
    });
  }

  if (!ensure && before.configured && !before.allOk) {
    // Auto-ensure when current map is broken — Preview recovery path.
  }

  const ensured: Record<string, { priceId: string; created: boolean; idPrefix: string }> = {};
  for (const plan of PLANS) {
    const result = await findOrCreatePrice(stripe, plan);
    ensured[plan.env] = {
      priceId: result.priceId,
      created: result.created,
      idPrefix: result.priceId.slice(0, 12),
    };
  }

  // Dry-run Checkout with ensured premium price (no customer) — proves session create works.
  let checkoutDryRun: {
    ok: boolean;
    hasUrl: boolean;
    isTestSession: boolean;
    code: string | null;
    param: string | null;
  } | null = null;
  try {
    const dry = await stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price: ensured.STRIPE_PRICE_PREMIUM.priceId, quantity: 1 }],
      success_url: "https://example.com/ok",
      cancel_url: "https://example.com/cancel",
      customer_email: "checkout-dry-run@commercia.preview.test",
    });
    checkoutDryRun = {
      ok: Boolean(dry.url),
      hasUrl: Boolean(dry.url?.startsWith("https://")),
      isTestSession: Boolean(dry.id?.startsWith("cs_test_")),
      code: null,
      param: null,
    };
  } catch (error) {
    checkoutDryRun = {
      ok: false,
      hasUrl: false,
      isTestSession: false,
      code:
        error && typeof error === "object" && "code" in error
          ? String((error as { code?: string }).code ?? "")
          : "error",
      param:
        error && typeof error === "object" && "param" in error
          ? String((error as { param?: string }).param ?? "").slice(0, 40)
          : null,
    };
  }

  return NextResponse.json({
    ok: true,
    action: "ensured",
    before,
    ensured,
    checkoutDryRun,
    vercelHint:
      "Replace Preview STRIPE_PRICE_* with ensured.*.priceId then redeploy Preview (never Production).",
  });
}
