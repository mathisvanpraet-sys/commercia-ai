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
import { setTimeout as sleep } from "node:timers/promises";

const EXPECTED_PREVIEW_DEPLOY_HOST =
  "commercia-ai-git-stripe-test-mathisvanpraet-6611.vercel.app";

const DEPLOYMENT =
  process.env.PREVIEW_DEPLOYMENT_URL || `https://${EXPECTED_PREVIEW_DEPLOY_HOST}`;
const WORK = mkdtempSync(join(tmpdir(), "cmai-auth-verify-"));
const cookieJar = join(WORK, "cookies.txt");

const stamp = Date.now();
// Supabase Auth rejects disposable / reserved domains (e.g. example.com, inbox.test).
const testEmail = `commercia.auth.smoke.${stamp}@gmail.com`;
const testPassword = `AuthSmoke9!${stamp.toString(36)}`;
const wrongPassword = "WrongPass9!xxxx";

function quoteWin(arg) {
  if (process.platform !== "win32") return arg;
  return /\s/.test(arg) ? `"${arg}"` : arg;
}

function vercelCurl(path, { method = "GET", data, jar = cookieJar } = {}) {
  const bodyFile = join(WORK, `body-${Math.random().toString(16).slice(2)}.json`);
  const outFile = join(WORK, `out-${Math.random().toString(16).slice(2)}.txt`);
  const hdrFile = join(WORK, `hdr-${Math.random().toString(16).slice(2)}.txt`);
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
    "--dump-header",
    hdrFile,
    "--write-out",
    "%{http_code}",
  ];
  if (data !== undefined) {
    args.push("--header", "Content-Type: application/json");
    args.push("--data-binary", `@${bodyFile}`);
  }
  const res = spawnSync("npx", args.map(quoteWin), {
    encoding: "utf8",
    shell: true,
    cwd: process.cwd(),
    maxBuffer: 8 * 1024 * 1024,
    windowsHide: true,
  });
  const combined = `${res.stdout || ""}\n${res.stderr || ""}`;
  const body = existsSync(outFile) ? readFileSync(outFile, "utf8") : "";
  const headers = existsSync(hdrFile) ? readFileSync(hdrFile, "utf8") : "";
  let status = Number(combined.match(/(?:^|\D)(\d{3})(?:\D|$)/)?.[1] || 0);
  if (!status) {
    const fromHdr = headers.match(/^HTTP\/\S+\s+(\d{3})/m);
    if (fromHdr) status = Number(fromHdr[1]);
  }
  let json = null;
  try {
    json = JSON.parse(body);
  } catch {
    json = null;
  }
  if (status === 0 && json && typeof json === "object") {
    if (json.account || json.confirmationRequired || typeof json.message === "string") status = 200;
    else if (typeof json.error === "string") {
      if (/confirm|e-mail|email|mot de passe|incorrect/i.test(json.error)) status = 401;
      else if (/Indiquez/i.test(json.error)) status = 400;
      else if (/Trop de/i.test(json.error)) status = 429;
      else status = 400;
    }
  }
  const redirectUrl =
    headers.match(/^location:\s*(.+)$/im)?.[1]?.trim() ||
    body.match(/href=["']([^"']*connexion[^"']*)["']/i)?.[1] ||
    "";
  return { status, redirectUrl, json, body: body.slice(0, 500), headers: headers.slice(0, 400) };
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
    /\/connexion/i.test(r.redirectUrl) ||
    /\/connexion/i.test(r.body || "") ||
    /\/connexion/i.test(r.headers || "") ||
    // vercel curl often surfaces only the intermediate "Redirecting..." body for proxy redirects.
    (/Redirecting/i.test(r.body || "") && (r.status === 307 || r.status === 302 || r.status === 0));
  results.push(
    mark("private_dashboard_redirect", toConnexion, {
      status: r.status,
      redirectUrl: (r.redirectUrl || "").slice(0, 160),
      bodyHint: (r.body || "").slice(0, 40),
      headerHint: (r.headers || "").slice(0, 120),
    }),
  );
}

// 2) Register new user
{
  const r = vercelCurl("/api/auth/register", {
    method: "POST",
    data: { name: "Auth Smoke", email: testEmail, password: testPassword, ageConfirmed: true },
  });
  const ok =
    r.status === 200 &&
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

await sleep(1500);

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
    (typeof r.json?.error === "string" && /confirm|e-mail|email/i.test(r.json.error));
  results.push(
    mark("login_before_confirm_blocked", ok, {
      status: r.status,
      error: r.json?.error ?? null,
    }),
  );
}

// 4) Wrong password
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

await sleep(1500);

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

await sleep(1500);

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

// 7) Logout without session
{
  const jar = join(WORK, "logout.txt");
  writeFileSync(jar, "");
  const r = vercelCurl("/api/auth/logout", { method: "POST", jar });
  results.push(mark("logout_no_session_safe", r.status < 500, { status: r.status }));
}

const failed = results.filter((r) => !r.ok);
const summary = {
  deployment: DEPLOYMENT,
  testEmail,
  ok: failed.length === 0,
  passed: results.filter((r) => r.ok).length,
  total: results.length,
  results,
  notes: [
    "Email click / token exchange not asserted here (inbox not available in CI).",
    "Password reset completion requires recovery link from email or admin generateLink.",
  ],
};

console.log(JSON.stringify(summary, null, 2));
process.exit(failed.length === 0 ? 0 : 1);
