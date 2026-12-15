/**
 * Classify Stripe-related keys in an env file. Never prints secret values.
 * Usage: node scripts/classify-env-file.mjs .env.preview.pulled
 */
import { readFileSync, existsSync } from "node:fs";

const path = process.argv[2] || ".env.local";
if (!existsSync(path)) {
  console.log(`file=missing path=${path}`);
  process.exit(0);
}

const text = readFileSync(path, "utf8");
const keys = [
  "STRIPE_SECRET_KEY",
  "STRIPE_MODE",
  "STRIPE_WEBHOOK_SECRET",
  "STRIPE_PRICE_PREMIUM",
  "STRIPE_PRICE_PRO",
  "STRIPE_PRICE_BUSINESS",
  "CRON_SECRET",
  "VERCEL_AUTOMATION_BYPASS_SECRET",
];

function valueOf(name) {
  const re = new RegExp(`^${name}=(.*)$`, "m");
  const m = text.match(re);
  if (!m) return null;
  return m[1].trim().replace(/^["']|["']$/g, "");
}

console.log(`file=${path}`);
for (const k of keys) {
  const v = valueOf(k);
  if (v == null) {
    console.log(`${k}=missing`);
    continue;
  }
  if (!v) {
    console.log(`${k}=empty`);
    continue;
  }
  if (k === "STRIPE_SECRET_KEY") {
    console.log(
      `${k}=${v.startsWith("sk_test_") ? "sk_test" : v.startsWith("sk_live_") ? "sk_live" : "other"}`,
    );
  } else if (k === "STRIPE_WEBHOOK_SECRET") {
    console.log(`${k}=${v.startsWith("whsec_") ? "whsec" : "other"}`);
  } else if (k === "STRIPE_MODE") {
    console.log(`${k}=${v}`);
  } else if (k.startsWith("STRIPE_PRICE_")) {
    console.log(`${k}=${v.startsWith("price_") ? "price_set" : "set"}`);
  } else if (k === "CRON_SECRET") {
    console.log(`${k}=${v.length >= 16 ? "set_len_ok" : "set_short"}`);
  } else {
    console.log(`${k}=set`);
  }
}
