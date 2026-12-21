/**
 * Production build using only public Preview variables.
 * Prevents NEXT_PUBLIC Production values from being inlined from .env.local.
 * Never prints secrets.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const PREVIEW_HOST = "livffvwtlwlyrfqetbwz.supabase.co";
const PROD_HOST = "syptbvgoahwbhxqotmdr.supabase.co";
const SOURCE = ".env.preview.pulled";
const PORT = process.env.PREVIEW_PUBLIC_LOCAL_PORT || "3025";
const BASE = `http://127.0.0.1:${PORT}`;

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

const pulled = load(SOURCE);
const url = (pulled.NEXT_PUBLIC_SUPABASE_URL || "").trim().replace(/\/$/, "");
const anon = (pulled.NEXT_PUBLIC_SUPABASE_ANON_KEY || "").trim();
const host = hostOf(url);

if (!url || !anon || host !== PREVIEW_HOST || host === PROD_HOST) {
  console.error(JSON.stringify({ ok: false, reason: "preview_public_env_invalid", host: host || null }));
  process.exit(2);
}

const env = {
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
  NEXT_DIST_DIR: process.env.NEXT_DIST_DIR || ".next-preview-final",
};

console.log(JSON.stringify({
  ok: true,
  phase: "build",
  host,
  productionHost: false,
  distDir: env.NEXT_DIST_DIR,
}));

const tsconfigBefore = existsSync("tsconfig.json") ? readFileSync("tsconfig.json") : null;
let status = 1;
try {
  const result = spawnSync(process.execPath, ["node_modules/next/dist/bin/next", "build"], {
    stdio: "inherit",
    env,
  });
  status = result.status ?? 1;
} finally {
  // Next.js documents that it updates tsconfig include paths for the active distDir.
  // Isolated Preview builds must not leave that local rewrite in the working tree.
  if (tsconfigBefore) {
    const current = existsSync("tsconfig.json") ? readFileSync("tsconfig.json") : null;
    if (!current || !current.equals(tsconfigBefore)) {
      writeFileSync("tsconfig.json", tsconfigBefore);
      console.log(JSON.stringify({ tsconfigRestored: true }));
    }
  }
}
process.exit(status);
