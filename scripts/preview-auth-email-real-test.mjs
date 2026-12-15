/**
 * Real Preview email confirmation + password recovery test protocol.
 * Does not print secrets. Does not modify existing users.
 *
 * Modes:
 *   node scripts/preview-auth-email-real-test.mjs print
 *   node scripts/preview-auth-email-real-test.mjs register
 *   node scripts/preview-auth-email-real-test.mjs check-link --url "<pasted confirmation or recovery URL>"
 *
 * After you click the email link (or paste it), check-link verifies:
 * - host is Preview vercel.app (never commercia-ai.com production marketing)
 * - path contains /auth/recuperation
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SITE =
  "https://commercia-ai-git-stripe-test-mathisvanpraet-6611.vercel.app";
const DEPLOYMENT = process.env.PREVIEW_DEPLOYMENT_URL || SITE;
const PROD_MARKETING = /(^|\.)commercia-ai\.com$/i;

const mode = process.argv[2] || "print";

function quoteWin(arg) {
  if (process.platform !== "win32") return arg;
  return /\s/.test(arg) ? `"${arg}"` : arg;
}

function vercelCurl(path, { method = "GET", data } = {}) {
  const WORK = mkdtempSync(join(tmpdir(), "auth-real-"));
  const bodyFile = join(WORK, "body.json");
  const outFile = join(WORK, "out.txt");
  const jar = join(WORK, "jar.txt");
  writeFileSync(jar, "");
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
  const body = existsSync(outFile) ? readFileSync(outFile, "utf8") : "";
  let status = Number(`${res.stdout || ""}`.match(/(?:^|\D)(\d{3})(?:\D|$)/)?.[1] || 0);
  let json = null;
  try {
    json = JSON.parse(body);
  } catch {
    json = null;
  }
  if (status === 0 && json?.account) status = 200;
  if (status === 0 && typeof json?.error === "string") {
    status = /Trop d'e-mails|rate/i.test(json.error) ? 429 : 400;
  }
  return { status, json };
}

function analyzeLink(raw) {
  const url = new URL(raw.trim());
  const host = url.hostname.toLowerCase();
  const redirectTo = url.searchParams.get("redirect_to");
  let redirectHost = null;
  let redirectPath = null;
  if (redirectTo) {
    try {
      const r = new URL(redirectTo);
      redirectHost = r.hostname.toLowerCase();
      redirectPath = r.pathname;
    } catch {
      /* ignore */
    }
  }
  const isProdMarketing = PROD_MARKETING.test(host) || (redirectHost && PROD_MARKETING.test(redirectHost));
  const isPreviewVercel =
    host.endsWith(".vercel.app") ||
    (redirectHost && redirectHost.endsWith(".vercel.app"));
  const hasRecuperation =
    url.pathname.includes("/auth/recuperation") ||
    (redirectPath && redirectPath.includes("/auth/recuperation")) ||
    (redirectTo && redirectTo.includes("/auth/recuperation"));
  return {
    ok: Boolean(isPreviewVercel && hasRecuperation && !isProdMarketing),
    host,
    path: url.pathname,
    hasCode: url.searchParams.has("code"),
    hasTokenHash: url.searchParams.has("token_hash") || url.searchParams.has("token"),
    type: url.searchParams.get("type"),
    redirectTo,
    redirectHost,
    redirectPath,
    isPreviewVercel,
    isProdMarketing,
    hasRecuperation,
  };
}

if (mode === "print") {
  const stamp = Date.now();
  const emailHint = `use a mailbox YOU control, e.g. you+commercia.preview.${stamp}@gmail.com`;
  console.log(
    JSON.stringify(
      {
        title: "Preview real email test protocol",
        deployment: DEPLOYMENT,
        siteUrlExpected: SITE,
        steps: [
          "1. Apply Auth URL Configuration on Preview (see: node scripts/preview-auth-url-settings.mjs).",
          "2. Confirm Email remains ON.",
          `3. Register: node scripts/preview-auth-email-real-test.mjs register`,
          `4. Open the confirmation email on ${emailHint} — do not use Production.`,
          "5. Before clicking, copy the link and run: node scripts/preview-auth-email-real-test.mjs check-link --url \"PASTE\"",
          "6. Click the link in the same browser; expect /connexion?confirme=1 on Preview host.",
          "7. Log in on Preview with the new password.",
          "8. Request forgot password on Preview /mot-de-passe-oublie.",
          "9. check-link the recovery URL; click; set new password on /reinitialiser; login again.",
        ],
        passCriteria: [
          "Links never point to commercia-ai.com marketing production.",
          "redirect_to / final URL uses vercel.app Preview + /auth/recuperation.",
          "After confirm: connexion?confirme=1",
          "After recovery callback: /reinitialiser then successful login with new password.",
        ],
      },
      null,
      2,
    ),
  );
  process.exit(0);
}

if (mode === "register") {
  const stamp = Date.now();
  const email = process.env.TEST_EMAIL || `commercia.preview.real.${stamp}@gmail.com`;
  const password = process.env.TEST_PASSWORD || `RealAuth9!${stamp.toString(36)}`;
  const r = vercelCurl("/api/auth/register", {
    method: "POST",
    data: { name: "Preview Real", email, password },
  });
  console.log(
    JSON.stringify(
      {
        ok: r.status === 200 && r.json?.confirmationRequired === true,
        status: r.status,
        email,
        passwordPrinted: false,
        passwordEnvHint: "Password not printed. Re-use TEST_PASSWORD if set; else check your local shell history carefully.",
        confirmationRequired: r.json?.confirmationRequired ?? null,
        emailVerified: r.json?.account?.emailVerified ?? null,
        error: r.json?.error ?? null,
        debugCode: r.json?.debugCode ?? null,
        next: "Wait for email, then check-link with the confirmation URL.",
      },
      null,
      2,
    ),
  );
  process.exit(r.status === 200 && r.json?.confirmationRequired === true ? 0 : 1);
}

if (mode === "check-link") {
  const idx = process.argv.indexOf("--url");
  const raw = idx >= 0 ? process.argv[idx + 1] : "";
  if (!raw) {
    console.log(JSON.stringify({ ok: false, error: "missing --url" }));
    process.exit(1);
  }
  const analysis = analyzeLink(raw);
  console.log(JSON.stringify(analysis, null, 2));
  process.exit(analysis.ok ? 0 : 1);
}

console.log(JSON.stringify({ ok: false, error: "unknown_mode", mode }));
process.exit(1);
