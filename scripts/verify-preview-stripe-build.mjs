/**
 * Fail closed on Vercel Preview if Stripe secret is Live.
 * Logs kinds only — never prints secret values.
 */
const vercelEnv = (process.env.VERCEL_ENV || "").trim();
if (vercelEnv !== "preview") {
  process.exit(0);
}

const secret = (process.env.STRIPE_SECRET_KEY || "").trim();
const mode = (process.env.STRIPE_MODE || "").trim().toLowerCase();
const webhook = (process.env.STRIPE_WEBHOOK_SECRET || "").trim();
const prices = [
  process.env.STRIPE_PRICE_PREMIUM,
  process.env.STRIPE_PRICE_PRO,
  process.env.STRIPE_PRICE_BUSINESS,
].map((v) => (v || "").trim());

const secretKind = !secret
  ? "missing"
  : secret.startsWith("sk_test_")
    ? "sk_test"
    : secret.startsWith("sk_live_")
      ? "sk_live"
      : "other";
const webhookKind = !webhook
  ? "missing"
  : webhook.startsWith("whsec_")
    ? "whsec"
    : "other";
const priceOk = prices.every((p) => p.startsWith("price_")) && new Set(prices).size === 3;

console.log(
  JSON.stringify({
    scope: "preview_stripe_build_gate",
    secretKind,
    mode: mode || "unset",
    webhookKind,
    priceMapComplete: priceOk,
  }),
);

if (secretKind === "sk_live" || mode === "live") {
  console.error(
    "REFUSED: Preview must use Stripe TEST (sk_test_ + STRIPE_MODE=test). Production vars untouched.",
  );
  process.exit(1);
}

if (secretKind !== "sk_test" || !priceOk) {
  console.error(
    "REFUSED: Preview Stripe incomplete (need sk_test_ + three distinct TEST price IDs).",
  );
  process.exit(1);
}

console.log("preview_stripe_build_gate=ok_test");
