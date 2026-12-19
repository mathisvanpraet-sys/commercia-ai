/**
 * Classify a pulled env file for Stripe shape — never prints secret values.
 * Usage: node scripts/tmp-classify-pulled-stripe.mjs <envfile>
 */
import { readFileSync, existsSync } from "node:fs";

const file = process.argv[2];
if (!file || !existsSync(file)) {
  console.log(JSON.stringify({ ok: false, error: "envfile_missing" }));
  process.exit(1);
}

const text = readFileSync(file, "utf8");
const map = {};
for (const line of text.split(/\r?\n/)) {
  const m = line.match(/^([A-Z0-9_]+)\s*=\s*(.*)$/);
  if (!m) continue;
  let v = m[2].trim();
  if (
    (v.startsWith('"') && v.endsWith('"')) ||
    (v.startsWith("'") && v.endsWith("'"))
  ) {
    v = v.slice(1, -1);
  }
  map[m[1]] = v;
}

function shape(k) {
  const v = map[k] || "";
  if (!v) return { k, set: false };
  return {
    k,
    set: true,
    len: v.length,
    prefix: v.slice(0, 8),
    looksPrice: v.startsWith("price_"),
    looksSkTest: v.startsWith("sk_test_"),
    looksSkLive: v.startsWith("sk_live_"),
    looksWhsec: v.startsWith("whsec_"),
  };
}

const prices = [
  map.STRIPE_PRICE_PREMIUM,
  map.STRIPE_PRICE_PRO,
  map.STRIPE_PRICE_BUSINESS,
].filter(Boolean);

console.log(
  JSON.stringify(
    {
      ok: true,
      mode: map.STRIPE_MODE || null,
      key: shape("STRIPE_SECRET_KEY"),
      premium: shape("STRIPE_PRICE_PREMIUM"),
      pro: shape("STRIPE_PRICE_PRO"),
      business: shape("STRIPE_PRICE_BUSINESS"),
      webhook: shape("STRIPE_WEBHOOK_SECRET"),
      distinctPrices: new Set(prices).size,
    },
    null,
    2,
  ),
);
