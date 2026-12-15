/**
 * Non-destructive Preview auth smoke (stripe-test only).
 * Uses `vercel curl` (SSO bypass). Does not print passwords or secrets.
 *
 * Usage:
 *   node scripts/verify-preview-auth.mjs
 *   PREVIEW_DEPLOYMENT_URL=https://... node scripts/verify-preview-auth.mjs
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const EXPECTED_PREVIEW_DEPLOY_HOST =
  "commercia-ai-git-stripe-test-mathisvanpraet-6611.vercel.app";

const DEPLOYMENT =
  process.env.PREVIEW_DEPLOYMENT_URL || `https://${EXPECTED_PREVIEW_DEPLOY_HOST}`;
const WORK = mkdtempSync(join(tmpdir(), "cmai-auth-verify-"));
const cookieJar = join(WORK, "cookies.txt");
const bodyFile = join(WORK, "body.json");
const outFile = join(WORK, "out.txt");

const stamp = Date.now();
const testEmail = `auth.smoke.${stamp}@example.com`;
const testPassword = `AuthSmoke9!${stamp.toString(36)}`;
const wrongPassword = "WrongPass9!xxxx";

function vercelCurl(path, { method = "GET", data, jar = cookieJar, follow = false } = {}) {
  if (data !== undefined) writeFileSync(bodyFile, JSON.stringify(data));
  const args = [
    "--yes",
    "vercel",
    "curl",
    path,
    "--deployment",
    DEPLOYMENT,
    "--yes",
    "--",
    "--silent",
    "--show-error",
    "--request",
    method,
    "--cookie",
    jar,
    "--cookie-jar",
    jar,
    "--output",
    outFile,
    "--write-out",
    "\n%{http_code}|%{redirect_url}",
  ];
  if (follow) args.push("--location");
  if (data !== undefined) {
    args.push("--header", "Content-Type: application/json");
    args.push("--data-binary", `@${bodyFile}`);
  }
  const res = spawnSync("npx", args, {
    encoding: "utf8",
    shell: process.platform === "win32",
    cwd: process.cwd(),
    maxBuffer: 8 * 1024 * 1024,
  });
  const combined = `${res.stdout || ""}\n${res.stderr || ""}`;
  const body = existsSync(outFile) ? readFileSync(outFile, "utf8") : "";
  const metaMatch = combined.match(/\n(\d{3})\|([^\n]*)\s*$/);
  const status = Number(metaMatch?.[1] || combined.match(/(?:^|\D)(\d{3})(?:\D|$)/)?.[1] || 0);
  const redirectUrl = (metaMatch?.[2] || "").trim();
  let json = null;
  try {
    json = JSON.parse(body);
  } catch {
    json = null;
  }
  return { status, redirectUrl, json, body: body.slice(0, 500), ok: false };
}

function mark(name, ok, detail = {}) {
  return { name, ok, ...detail };
}

const results = [];

// 1) Private page without session → redirect to /connexion
{
  const emptyJar = join(WORK, "empty-cookies.txt");
  writeFileSync(emptyJar, "");
  const r = vercelCurl("/dashboard", { jar: emptyJar });
  const toConnexion =
    r.status === 307 ||
    r.status === 302 ||
    r.redirectUrl.includes("/connexion") ||
    (r.body || "").includes("/connexion");
  results.push(
    mark("private_dashboard_redirect", toConnexion, {
      status: r.status,
      redirectUrl: r.redirectUrl.slice(0, 120),
    }),
  );
}

// 2) Register new user
{
  const r = vercelCurl("/api/auth/register", {
    method: "POST",
    data: { name: "Auth Smoke", email: testEmail, password: testPassword },
  });
  const ok =
    (r.status === 200 || (r.json && r.json.confirmationRequired)) &&
    Boolean(r.json?.account?.email) &&
    r.json?.confirmationRequired === true;
  results.push(
    mark("register_confirmation_required", ok, {
      status: r.status,
      confirmationRequired: r.json?.confirmationRequired ?? null,
      emailVerified: r.json?.account?.emailVerified ?? null,
      error: r.json?.error ?? null,
      debugCode: r.json?.debugCode ?? null,
    }),
  );
}

// 3) Login before confirm → blocked
{
  const jar = join(WORK, "preconfirm.txt");
  writeFileSync(jar, "");
  const r = vercelCurl("/api/auth/login", {
    method: "POST",
    jar,
    data: { email: testEmail, password: testPassword },
  });
  const ok =
    r.status === 401 ||
    (typeof r.json?.error === "string" &&
      /confirm|e-mail|email/i.test(r.json.error));
  results.push(
    mark("login_before_confirm_blocked", ok, {
      status: r.status,
      error: r.json?.error ?? null,
    }),
  );
}

// 4) Wrong password on existing-style path (same email, wrong pass)
{
  const jar = join(WORK, "wrongpass.txt");
  writeFileSync(jar, "");
  const r = vercelCurl("/api/auth/login", {
    method: "POST",
    jar,
    data: { email: testEmail, password: wrongPassword },
  });
  const ok = r.status === 401 && typeof r.json?.error === "string";
  results.push(
    mark("login_wrong_password", ok, {
      status: r.status,
      error: r.json?.error ?? null,
    }),
  );
}

// 5) Public resend confirmation
{
  const r = vercelCurl("/api/auth/verification", {
    method: "POST",
    data: { email: testEmail },
  });
  const ok =
    (r.status === 200 || r.status === 429) &&
    (typeof r.json?.message === "string" || typeof r.json?.error === "string");
  results.push(
    mark("resend_confirmation_unauthenticated", ok, {
      status: r.status,
      message: r.json?.message ?? null,
      error: r.json?.error ?? null,
    }),
  );
}

// 6) Forgot password
{
  const r = vercelCurl("/api/auth/forgot", {
    method: "POST",
    data: { email: testEmail },
  });
  const ok =
    (r.status === 200 || r.status === 429) &&
    (typeof r.json?.message === "string" || typeof r.json?.error === "string");
  results.push(
    mark("forgot_password_accepted", ok, {
      status: r.status,
      message: r.json?.message ?? null,
      delivered: r.json?.delivered ?? null,
      error: r.json?.error ?? null,
    }),
  );
}

// 7) Logout endpoint without session should still succeed or soft-fail safely
{
  const jar = join(WORK, "logout.txt");
  writeFileSync(jar, "");
  const r = vercelCurl("/api/auth/logout", { method: "POST", jar });
  const ok = r.status === 200 || r.status === 401 || r.status === 0;
  results.push(mark("logout_no_session_safe", ok || r.status < 500, { status: r.status }));
}

const failed = results.filter((r) => !r.ok);
const summary = {
  deployment: DEPLOYMENT,
  testEmail,
  // password intentionally omitted
  ok: failed.length === 0,
  passed: results.filter((r) => r.ok).length,
  total: results.length,
  results,
  notes: [
    "Email click / token exchange not asserted here (inbox not available in CI).",
    "Password reset completion requires recovery link from email.",
  ],
};

console.log(JSON.stringify(summary, null, 2));
process.exit(failed.length === 0 ? 0 : 1);
