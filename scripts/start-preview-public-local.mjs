/**
 * Start an isolated Next.js server on Preview public variables only.
 * Uses `next start` so it can run beside an existing Production-pointing `next dev`.
 * Never prints secrets. Never loads Production hosts into this process.
 *
 * Usage:
 *   node scripts/build-preview-public-local.mjs
 *   node scripts/start-preview-public-local.mjs
 */
import { spawn } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const PREVIEW_HOST = "livffvwtlwlyrfqetbwz.supabase.co";
const PROD_HOST = "syptbvgoahwbhxqotmdr.supabase.co";
const PORT = process.env.PREVIEW_PUBLIC_LOCAL_PORT || "3025";
const BASE = `http://127.0.0.1:${PORT}`;
const SOURCE = ".env.preview.pulled";

function load(path) {
  const out = {};
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const i = t.indexOf("=");
    if (i < 0) continue;
    let v = t.slice(i + 1);
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    out[t.slice(0, i)] = v;
  }
  return out;
}

function hostOf(url) {
  try {
    return new URL(url).host;
  } catch {
    return "";
  }
}

if (!existsSync(SOURCE)) {
  console.error(JSON.stringify({ ok: false, reason: "missing_.env.preview.pulled" }));
  process.exit(1);
}
if (!existsSync(".next/BUILD_ID")) {
  console.error(JSON.stringify({ ok: false, reason: "missing_build_run_build-preview-public-local" }));
  process.exit(1);
}

const pulled = load(SOURCE);
const url = (pulled.NEXT_PUBLIC_SUPABASE_URL || "").trim().replace(/\/$/, "");
const anon = (pulled.NEXT_PUBLIC_SUPABASE_ANON_KEY || "").trim();
const host = hostOf(url);

if (!url || !anon) {
  console.error(JSON.stringify({ ok: false, reason: "missing_public_preview_vars" }));
  process.exit(1);
}
if (host === PROD_HOST) {
  console.error(JSON.stringify({ ok: false, reason: "refusing_production_host" }));
  process.exit(2);
}
if (host !== PREVIEW_HOST) {
  console.error(JSON.stringify({ ok: false, reason: "unexpected_host", host }));
  process.exit(2);
}
if (/SENSITIVE|REDACTED|\*\*\*/i.test(anon) || anon.length < 20) {
  console.error(JSON.stringify({ ok: false, reason: "anon_key_unusable" }));
  process.exit(3);
}

writeFileSync(
  ".env.preview.public.local",
  [
    "# Isolated local Preview public runtime. Gitignored. No admin secrets.",
    `NEXT_PUBLIC_SUPABASE_URL=${url}`,
    `NEXT_PUBLIC_SUPABASE_ANON_KEY=${anon}`,
    `NEXT_PUBLIC_SITE_URL=${BASE}`,
    `SUPABASE_URL=${url}`,
    "SUPABASE_SERVICE_ROLE_KEY=",
    "OPENAI_API_KEY=",
    "AI_TEST_MODE=strict",
    "",
  ].join("\n"),
  { mode: 0o600 },
);

const childEnv = {
  ...process.env,
  NEXT_PUBLIC_SUPABASE_URL: url,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: anon,
  NEXT_PUBLIC_SITE_URL: BASE,
  SUPABASE_URL: url,
  SUPABASE_SERVICE_ROLE_KEY: "",
  OPENAI_API_KEY: "",
  VIDEO_OPENAI_API_KEY: "",
  STRIPE_SECRET_KEY: "",
  STRIPE_WEBHOOK_SECRET: "",
  STRIPE_MODE: "",
  CRON_SECRET: "",
  RESEND_API_KEY: "",
  ADMIN_USER_IDS: "",
  AI_TEST_MODE: "strict",
  VIDEO_LIVE_ENABLED: "",
  VIDEO_JOB_OWNER_SECRET: "",
  SHOPIFY_LIVE_WRITE: "",
  SHOPIFY_PUBLISH_ENABLED: "",
  SHOPIFY_CLIENT_ID: "",
  SHOPIFY_CLIENT_SECRET: "",
  SHOPIFY_TOKEN_ENCRYPTION_KEY: "",
  AUTH_RECOVERY_SENDS_ENABLED: "",
  DATABASE_URL: "",
  SUPABASE_ACCESS_TOKEN: "",
  ORG_ACTIVE_BILLING_RPC: "",
};

console.log(
  JSON.stringify({
    ok: true,
    host,
    port: Number(PORT),
    base: BASE,
    serviceRolePresent: false,
    openaiPresent: false,
    productionHost: false,
  }),
);

const nextBin = resolve("node_modules/next/dist/bin/next");
const child = spawn(
  process.execPath,
  [nextBin, "start", "--port", String(PORT), "--hostname", "127.0.0.1"],
  {
    stdio: "inherit",
    env: childEnv,
  },
);
child.on("exit", (code) => process.exit(code ?? 1));
