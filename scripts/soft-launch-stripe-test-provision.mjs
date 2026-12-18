/**
 * Provision Stripe TEST products/prices + optional webhook for soft-launch.
 * Loads secrets from process.env (use: npx vercel env run --environment=production -- …)
 * Never prints secret values or full price contents beyond price_ id prefixes already public-shaped.
 *
 *   npx --yes vercel@latest env run --environment=production -- node scripts/soft-launch-stripe-test-provision.mjs
 *
 * Writes kinds-only status JSON + price IDs to a local temp file for vercel env add (price IDs are not secret).
 * Webhook secret written to a local ACL-restricted file; never logged.
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { homedir, tmpdir } from "node:os";
import Stripe from "stripe";

const OUT_DIR = join(homedir(), ".commercia-local-backups", "soft-launch-stripe-provision");
mkdirSync(OUT_DIR, { recursive: true });

function fail(msg) {
  console.error(JSON.stringify({ ok: false, error: msg }));
  process.exit(2);
}

const secret = process.env.STRIPE_SECRET_KEY?.trim() || "";
const mode = (process.env.STRIPE_MODE || "").trim().toLowerCase();

if (!secret) fail("STRIPE_SECRET_KEY_missing_in_process_env");
if (secret.startsWith("sk_live_")) fail("REFUSED_live_secret");
if (!secret.startsWith("sk_test_")) fail("STRIPE_SECRET_KEY_not_sk_test");
if (mode && mode !== "test") fail("STRIPE_MODE_not_test");

const stripe = new Stripe(secret);

const PLANS = [
  {
    env: "STRIPE_PRICE_PREMIUM",
    productName: "Commercia AI Premium",
    amount: 5990,
    lookup: "commercia_premium_monthly_eur",
    nickname: "premium_monthly",
  },
  {
    env: "STRIPE_PRICE_PRO",
    productName: "Commercia AI Pro",
    amount: 14990,
    lookup: "commercia_pro_monthly_eur",
    nickname: "pro_monthly",
  },
  {
    env: "STRIPE_PRICE_BUSINESS",
    productName: "Commercia AI Business",
    amount: 29990,
    lookup: "commercia_business_monthly_eur",
    nickname: "business_monthly",
  },
];

async function findOrCreatePrice(plan) {
  // Prefer existing lookup_key price
  const byLookup = await stripe.prices.list({
    lookup_keys: [plan.lookup],
    active: true,
    limit: 1,
  });
  if (byLookup.data[0]) {
    return { priceId: byLookup.data[0].id, productId: String(byLookup.data[0].product), created: false };
  }

  // Search products by name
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

  // Reuse matching recurring EUR monthly amount if present
  const prices = await stripe.prices.list({ product: product.id, active: true, limit: 20 });
  const match = prices.data.find(
    (p) =>
      p.currency === "eur" &&
      p.unit_amount === plan.amount &&
      p.recurring?.interval === "month" &&
      p.type === "recurring",
  );
  if (match) {
    // Attach lookup_key if missing (best-effort)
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

const results = {};
for (const plan of PLANS) {
  results[plan.env] = await findOrCreatePrice(plan);
}

const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://commercia-ai-one.vercel.app").replace(
  /\/$/,
  "",
);
const webhookUrl = `${siteUrl}/api/billing/webhook`;

let webhook = { configured: false, endpointId: null, secretWritten: false };
const existing = await stripe.webhookEndpoints.list({ limit: 100 });
let endpoint = existing.data.find((e) => e.url === webhookUrl && e.status === "enabled");

const enabledEvents = [
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "invoice.paid",
  "invoice.payment_failed",
  "invoice.payment_action_required",
];

if (!endpoint) {
  endpoint = await stripe.webhookEndpoints.create({
    url: webhookUrl,
    enabled_events: enabledEvents,
    description: "Commercia AI soft-launch TEST",
    metadata: { commercia: "soft_launch_test" },
  });
  webhook.configured = true;
} else {
  webhook.configured = true;
  webhook.endpointId = endpoint.id;
  // secret only returned on create — if already exists, keep existing Vercel secret or recreate
}

if (endpoint?.secret) {
  const secretPath = join(OUT_DIR, "stripe-webhook-secret.local");
  writeFileSync(secretPath, endpoint.secret, { encoding: "utf8", mode: 0o600 });
  webhook.secretWritten = true;
  webhook.secretPath = secretPath;
  webhook.endpointId = endpoint.id;
} else if (endpoint) {
  webhook.endpointId = endpoint.id;
  webhook.secretWritten = false;
  webhook.note =
    "Endpoint already existed; Stripe does not re-return whsec. Rotate via Dashboard or delete+recreate if Vercel secret missing.";
}

const priceMapPath = join(OUT_DIR, "stripe-test-price-ids.json");
const priceMap = {
  STRIPE_PRICE_PREMIUM: results.STRIPE_PRICE_PREMIUM.priceId,
  STRIPE_PRICE_PRO: results.STRIPE_PRICE_PRO.priceId,
  STRIPE_PRICE_BUSINESS: results.STRIPE_PRICE_BUSINESS.priceId,
  webhookUrl,
  endpointId: webhook.endpointId,
  mode: "test",
  amountsEurCents: { premium: 5990, pro: 14990, business: 29990 },
};
writeFileSync(priceMapPath, JSON.stringify(priceMap, null, 2), "utf8");

const report = {
  ok: true,
  mode: "test",
  secretKind: "sk_test",
  prices: Object.fromEntries(
    Object.entries(results).map(([k, v]) => [
      k,
      { priceId: v.priceId, created: v.created, idPrefix: String(v.priceId).slice(0, 8) },
    ]),
  ),
  webhook: {
    configured: webhook.configured,
    endpointId: webhook.endpointId,
    secretWritten: webhook.secretWritten,
    note: webhook.note || null,
    urlHost: new URL(webhookUrl).host,
  },
  artifacts: {
    priceMapPath,
    webhookSecretPath: webhook.secretWritten ? webhook.secretPath : null,
  },
};

console.log(JSON.stringify(report, null, 2));
