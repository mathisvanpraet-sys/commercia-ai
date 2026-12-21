/**
 * Create one isolated Preview Pro fixture. Preview host only.
 * Never prints passwords. Does not send mail. Does not touch Production.
 *
 * Usage:
 *   node scripts/preview-provision-pro-fixture.mjs
 *   node scripts/preview-provision-pro-fixture.mjs verify
 */
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";

const PREVIEW_HOST = "livffvwtlwlyrfqetbwz.supabase.co";
const PROD_HOST = "syptbvgoahwbhxqotmdr.supabase.co";
const CREDS_FILE = join(tmpdir(), "cmai-pro-fixture.json");
const mode = process.argv[2] || "provision";

function loadEnvFile(path) {
  if (!existsSync(path)) return {};
  const env = {};
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!m) continue;
    env[m[1]] = m[2].replace(/^"|"$/g, "").trim();
  }
  return env;
}

function hostOf(value) {
  try {
    return new URL(value).hostname.toLowerCase();
  } catch {
    return "";
  }
}

const runtime = loadEnvFile("preview-runtime.vars");
const url = (runtime.NEXT_PUBLIC_SUPABASE_URL || runtime.SUPABASE_URL || "").trim();
const service = (runtime.SUPABASE_SERVICE_ROLE_KEY || "").trim();
const host = hostOf(url);

if (host === PROD_HOST) {
  console.log(JSON.stringify({ ok: false, error: "refused_production" }));
  process.exit(1);
}
if (host !== PREVIEW_HOST || !service) {
  console.log(JSON.stringify({ ok: false, error: "preview_runtime_required", hostMatch: host === PREVIEW_HOST }));
  process.exit(1);
}

const admin = createClient(url, service, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function readAccount(userId) {
  const [{ data: profile }, { data: subscription }, { data: usage }, { data: media }] = await Promise.all([
    admin.from("profiles").select("name, role, mode").eq("id", userId).maybeSingle(),
    admin.from("subscriptions").select("plan, source, stripe_status").eq("user_id", userId).maybeSingle(),
    admin.from("usage_months").select("generation_count").eq("user_id", userId).maybeSingle(),
    admin.from("usage_media_months").select("image_count, video_count").eq("user_id", userId).maybeSingle(),
  ]);
  return {
    name: profile?.name ?? null,
    role: profile?.role ?? null,
    plan: subscription?.plan ?? null,
    source: subscription?.source ?? null,
    stripeStatus: subscription?.stripe_status ?? null,
    textUsed: usage?.generation_count ?? 0,
    imageUsed: media?.image_count ?? 0,
    videoUsed: media?.video_count ?? 0,
  };
}

if (mode === "verify") {
  if (!existsSync(CREDS_FILE)) {
    console.log(JSON.stringify({ ok: false, error: "missing_fixture_creds" }));
    process.exit(1);
  }
  const creds = JSON.parse(readFileSync(CREDS_FILE, "utf8"));
  const listed = await admin.auth.admin.getUserById(creds.userId);
  const account = await readAccount(creds.userId);
  const ok = listed.data.user?.id === creds.userId && account.plan === "pro" && account.role !== "admin";
  console.log(
    JSON.stringify(
      {
        ok,
        passwordPrinted: false,
        userIdPresent: Boolean(creds.userId),
        emailDomain: String(creds.email || "").split("@")[1] || null,
        account,
      },
      null,
      2,
    ),
  );
  process.exit(ok ? 0 : 1);
}

const stamp = Date.now();
const email = `mathisvanpraet+commercia.pro.${stamp}@gmail.com`;
const password = `FxPro9!${stamp.toString(36)}${randomBytes(3).toString("hex")}`;

const created = await admin.auth.admin.createUser({
  email,
  password,
  email_confirm: true,
  user_metadata: { name: "Fixture Pro Preview" },
});

if (created.error || !created.data.user) {
  console.log(JSON.stringify({ ok: false, error: created.error?.message || "create_failed" }));
  process.exit(1);
}

const userId = created.data.user.id;
const profileUpsert = await admin.from("profiles").upsert({
  id: userId,
  name: "Fixture Pro Preview",
  shop_name: "Commerce Test Pro",
  mode: "demo",
  role: "member",
});
const planUpsert = await admin.from("subscriptions").upsert({
  user_id: userId,
  plan: "pro",
  source: "test",
});

if (profileUpsert.error || planUpsert.error) {
  console.log(
    JSON.stringify({
      ok: false,
      error: profileUpsert.error?.message || planUpsert.error?.message || "upsert_failed",
    }),
  );
  process.exit(1);
}

const account = await readAccount(userId);
writeFileSync(
  CREDS_FILE,
  JSON.stringify(
    {
      createdAt: new Date().toISOString(),
      userId,
      email,
      password,
      plan: "pro",
    },
    null,
    2,
  ),
);

console.log(
  JSON.stringify(
    {
      ok: account.plan === "pro",
      passwordPrinted: false,
      emailsSent: false,
      credsFile: CREDS_FILE,
      productionTouched: false,
      account,
    },
    null,
    2,
  ),
);
process.exit(account.plan === "pro" ? 0 : 1);
