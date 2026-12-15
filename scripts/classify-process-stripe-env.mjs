/**
 * Classify Stripe env from process.env only (kinds). Never prints values.
 * Intended for: vercel env run --environment=preview -- node scripts/classify-process-stripe-env.mjs
 */
function kindSecret(v) {
  if (!v) return "missing";
  if (v.startsWith("sk_test_")) return "sk_test";
  if (v.startsWith("sk_live_")) return "sk_live";
  if (v === "[SENSITIVE]") return "placeholder";
  return "other";
}
function kindWebhook(v) {
  if (!v) return "missing";
  if (v.startsWith("whsec_")) return "whsec";
  if (v === "[SENSITIVE]") return "placeholder";
  return "other";
}
function kindPrice(v) {
  if (!v) return "missing";
  if (v.startsWith("price_")) return "price_set";
  if (v === "[SENSITIVE]") return "placeholder";
  return "set";
}

const secret = process.env.STRIPE_SECRET_KEY?.trim() ?? "";
const mode = process.env.STRIPE_MODE?.trim() ?? "";
const webhook = process.env.STRIPE_WEBHOOK_SECRET?.trim() ?? "";

console.log(`STRIPE_SECRET_KEY=${kindSecret(secret)}`);
console.log(`STRIPE_MODE=${mode || "missing"}`);
console.log(`STRIPE_WEBHOOK_SECRET=${kindWebhook(webhook)}`);
console.log(`STRIPE_PRICE_PREMIUM=${kindPrice(process.env.STRIPE_PRICE_PREMIUM?.trim())}`);
console.log(`STRIPE_PRICE_PRO=${kindPrice(process.env.STRIPE_PRICE_PRO?.trim())}`);
console.log(`STRIPE_PRICE_BUSINESS=${kindPrice(process.env.STRIPE_PRICE_BUSINESS?.trim())}`);
console.log(
  `CRON_SECRET=${process.env.CRON_SECRET?.trim() ? (process.env.CRON_SECRET.trim().length >= 16 ? "set_len_ok" : "set_short") : "missing"}`,
);
console.log(
  `clientReadyHint=${kindSecret(secret) === "sk_test" && (mode === "test" || mode === "" || mode === "missing")}`,
);
