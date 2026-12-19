/**
 * Soft-launch readiness (names + HTTP only — never prints secret values).
 *
 *   node scripts/soft-launch-readiness.mjs
 *   node scripts/soft-launch-readiness.mjs --base https://commercia-ai-one.vercel.app
 *
 * Does not deploy. Does not call Stripe Live. Does not spend OpenAI.
 */
import { execSync } from "node:child_process";

const BASE =
  (process.argv.includes("--base")
    ? process.argv[process.argv.indexOf("--base") + 1]
    : null) ||
  process.env.PROD_BASE_URL?.trim() ||
  "https://commercia-ai-one.vercel.app";

const REQUIRED = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "NEXT_PUBLIC_SITE_URL",
  "CRON_SECRET",
  "OPENAI_API_KEY",
  "STRIPE_SECRET_KEY",
  "STRIPE_MODE",
];

const SOFT_LAUNCH_STRIPE_TEST = [
  "STRIPE_PRICE_PREMIUM",
  "STRIPE_PRICE_PRO",
  "STRIPE_PRICE_BUSINESS",
];

const OPTIONAL_WEBHOOK = ["STRIPE_WEBHOOK_SECRET"];

const MUST_STAY_UNSET = ["AUTH_RECOVERY_SENDS_ENABLED", "VIDEO_LIVE_ENABLED", "SHOPIFY_LIVE_WRITE"];

function listProdEnvNames() {
  const out = execSync("npx --yes vercel@latest env ls production", {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  const names = new Set();
  for (const line of out.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z][A-Z0-9_]*)\s+/);
    if (m) names.add(m[1]);
  }
  return names;
}

async function httpCode(path, { method = "GET" } = {}) {
  const url = `${BASE.replace(/\/$/, "")}${path}`;
  try {
    const res = await fetch(url, { method, redirect: "manual" });
    return { path, method, status: res.status };
  } catch (e) {
    return { path, method, status: 0, error: String(e?.message || e) };
  }
}

const names = listProdEnvNames();

const required = REQUIRED.map((name) => ({ name, present: names.has(name) }));
const stripePrices = SOFT_LAUNCH_STRIPE_TEST.map((name) => ({
  name,
  present: names.has(name),
}));
const webhook = OPTIONAL_WEBHOOK.map((name) => ({ name, present: names.has(name) }));
const gated = MUST_STAY_UNSET.map((name) => ({
  name,
  present: names.has(name),
  okUnset: !names.has(name),
}));

const http = [];
for (const p of [
  "/",
  "/inscription",
  "/connexion",
  "/dashboard",
  "/tarifs",
  "/conditions",
  "/api/ops/supabase-env",
  "/api/ops/stripe-env",
]) {
  http.push(await httpCode(p));
}
http.push(await httpCode("/api/billing/checkout", { method: "POST" }));

const requiredOk = required.every((r) => r.present);
const pricesOk = stripePrices.every((r) => r.present);
const gatedOk = gated.every((g) => g.okUnset);
const pagesOk = http
  .filter((h) => ["/", "/inscription", "/connexion", "/tarifs"].includes(h.path))
  .every((h) => h.status === 200);
const opsUnauthorized =
  http.find((h) => h.path === "/api/ops/supabase-env")?.status === 401 &&
  http.find((h) => h.path === "/api/ops/stripe-env")?.status === 401;

const softLaunchGo =
  requiredOk && pricesOk && gatedOk && pagesOk && opsUnauthorized;

const report = {
  base: BASE,
  softLaunchGo,
  blockers: [
    !requiredOk ? "required_env_missing" : null,
    !pricesOk ? "stripe_test_price_ids_missing" : null,
    !gatedOk ? "dangerous_flags_present" : null,
    !pagesOk ? "public_pages_not_200" : null,
    !opsUnauthorized ? "ops_routes_unexpected_status" : null,
    "runtime_service_role_requires_authorized_redeploy",
    "vercel_freeze_must_stay_on_until_human_unfreeze_phrase",
  ].filter(Boolean),
  required,
  stripeTestPrices: stripePrices,
  webhookOptional: webhook,
  mustStayUnset: gated,
  http,
  nextHumanSteps: [
    "Create Stripe TEST products/prices → add STRIPE_PRICE_* to Vercel Production (test only)",
    "Optional: Stripe TEST webhook → STRIPE_WEBHOOK_SECRET",
    "Human phrase: unfreeze and redeploy Production for soft-launch",
    "Follow docs/production-launch/soft-launch-unfreeze-redeploy.md then re-freeze",
    "Do not enable AUTH_RECOVERY_SENDS_ENABLED / SMTP / DNS / Stripe Live yet",
  ],
};

console.log(JSON.stringify(report, null, 2));
process.exit(softLaunchGo ? 0 : 2);
