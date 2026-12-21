/**
 * Read-only Preview opening audit.
 * Never prints secrets. Refuses Production host.
 */
import { existsSync, readFileSync } from "node:fs";

function load(path) {
  if (!existsSync(path)) return {};
  const env = {};
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!m) continue;
    env[m[1]] = m[2].replace(/^"|"$/g, "").trim();
  }
  return env;
}

const PREVIEW_HOST = "livffvwtlwlyrfqetbwz.supabase.co";
const PROD_HOST = "syptbvgoahwbhxqotmdr.supabase.co";
const runtime = load("preview-runtime.vars");
const local = load(".env.local");
const url = runtime.NEXT_PUBLIC_SUPABASE_URL || "";
const anon = runtime.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
const service = runtime.SUPABASE_SERVICE_ROLE_KEY || "";

function hostOf(value) {
  try {
    return new URL(value).hostname;
  } catch {
    return null;
  }
}

function jwtRole(token) {
  try {
    const payload = JSON.parse(Buffer.from(token.split(".")[1] || "", "base64url").toString("utf8"));
    return payload.role || null;
  } catch {
    return token.startsWith("sb_") ? "sb_secret_or_publishable" : null;
  }
}

const host = hostOf(url);
const localHost = hostOf(local.NEXT_PUBLIC_SUPABASE_URL || local.SUPABASE_URL || "");

if (host !== PREVIEW_HOST) {
  console.log(JSON.stringify({ ok: false, error: "refused_non_preview", host }));
  process.exit(2);
}

const settingsRes = await fetch(`${url.replace(/\/$/, "")}/auth/v1/settings`, {
  headers: { apikey: anon, Authorization: `Bearer ${anon}` },
});
const settings = await settingsRes.json().catch(() => null);

async function probeTable(label, key) {
  const res = await fetch(`${url.replace(/\/$/, "")}/rest/v1/tester_feedback?select=id&limit=1`, {
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      Prefer: "count=exact",
    },
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return {
    label,
    status: res.status,
    missing:
      res.status === 404 ||
      String(text).includes("PGRST205") ||
      String(text).includes("Could not find the table") ||
      String(text).includes("does not exist"),
    errorCode: json?.code ?? null,
    message: typeof json?.message === "string" ? json.message.slice(0, 160) : text.slice(0, 160),
    rowCountHint: res.headers.get("content-range") || null,
  };
}

console.log(
  JSON.stringify(
    {
      ok: true,
      previewHost: host,
      localEnvHost: localHost,
      localIsPreview: localHost === PREVIEW_HOST,
      localIsProduction: localHost === PROD_HOST,
      keyRoles: {
        anon: jwtRole(anon),
        service: jwtRole(service),
        servicePresent: Boolean(service),
      },
      authSettings: {
        status: settingsRes.status,
        mailer_autoconfirm: settings?.mailer_autoconfirm ?? null,
        disable_signup: settings?.disable_signup ?? null,
        external_email: settings?.external?.email ?? null,
      },
      testerFeedbackTable: {
        anon: await probeTable("anon", anon),
        service: await probeTable("service", service),
      },
    },
    null,
    2,
  ),
);
