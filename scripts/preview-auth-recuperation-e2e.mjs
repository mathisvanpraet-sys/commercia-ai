/**
 * Real Preview E2E for /auth/recuperation callback paths.
 * Does NOT send recovery emails and does NOT open Supabase verify links.
 *
 * Usage:
 *   node scripts/preview-auth-recuperation-e2e.mjs
 *   PREVIEW_DEPLOYMENT_URL=https://... node scripts/preview-auth-recuperation-e2e.mjs
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const DEPLOYMENT =
  process.env.PREVIEW_DEPLOYMENT_URL ||
  "https://commercia-7zscjmehd-mathisvanpraet-6611.vercel.app";
const GIT_ALIAS =
  "https://commercia-ai-git-stripe-test-mathisvanpraet-6611.vercel.app";

function quoteWin(arg) {
  if (process.platform !== "win32") return arg;
  return /\s/.test(arg) ? `"${arg}"` : arg;
}

function vercelCurl(deployment, path, { method = "GET", headers = false } = {}) {
  const WORK = mkdtempSync(join(tmpdir(), "rec-e2e-"));
  const outFile = join(WORK, "out.txt");
  const hdrFile = join(WORK, "hdr.txt");
  const args = [
    "--yes",
    "vercel",
    "curl",
    path,
    "--deployment",
    deployment,
    "--yes",
    "--",
    "--silent",
    "--show-error",
    "--request",
    method,
    "--max-redirs",
    "0",
    "--output",
    outFile,
    "--write-out",
    "%{http_code}",
  ];
  if (headers) {
    args.push("--dump-header", hdrFile);
  }
  const res = spawnSync("npx", args.map(quoteWin), {
    encoding: "utf8",
    shell: true,
    cwd: process.cwd(),
    maxBuffer: 8 * 1024 * 1024,
    windowsHide: true,
  });
  const body = existsSync(outFile) ? readFileSync(outFile, "utf8") : "";
  const hdr = existsSync(hdrFile) ? readFileSync(hdrFile, "utf8") : "";
  const status = Number(`${res.stdout || ""}`.match(/(\d{3})\s*$/)?.[1] || 0);
  const location = hdr.match(/^location:\s*(.+)$/im)?.[1]?.trim() || null;
  return { status, body, location, hdr };
}

function analyzeLocation(location) {
  if (!location) return { location: null };
  try {
    const u = new URL(location, DEPLOYMENT);
    return {
      location,
      path: u.pathname,
      hasErreurLien: u.searchParams.get("erreur") === "lien",
      hasConfirme: u.searchParams.get("confirme") === "1",
      host: u.hostname,
      isProdMarketing: /commercia-ai\.com$/i.test(u.hostname),
    };
  } catch {
    return { location, parseError: true };
  }
}

const report = {
  deployment: DEPLOYMENT,
  gitAlias: GIT_ALIAS,
  cases: {},
};

// 1) Landing page HTML markers (new client callback)
{
  const page = vercelCurl(DEPLOYMENT, "/auth/recuperation");
  const alias = vercelCurl(GIT_ALIAS, "/auth/recuperation");
  report.cases.landingPage = {
    deployment: {
      status: page.status,
      hasClientCopy: /Ouverture du lien sécurisé/.test(page.body),
      bodyLen: page.body.length,
    },
    gitAlias: {
      status: alias.status,
      hasClientCopy: /Ouverture du lien sécurisé/.test(alias.body),
      bodyLen: alias.body.length,
    },
    sameClientCopy:
      /Ouverture du lien sécurisé/.test(page.body) &&
      /Ouverture du lien sécurisé/.test(alias.body),
  };
}

// 2) API empty → erreur=lien (no credential)
{
  const r = vercelCurl(DEPLOYMENT, "/api/auth/recuperation", { headers: true });
  report.cases.apiEmpty = {
    status: r.status,
    ...analyzeLocation(r.location),
    expect: "redirect /reinitialiser?erreur=lien",
    pass: r.status >= 300 && r.status < 400 && /erreur=lien/.test(r.location || ""),
  };
}

// 3) API fake PKCE code → erreur=lien (invalid/used)
{
  const r = vercelCurl(
    DEPLOYMENT,
    "/api/auth/recuperation?code=e2e-fake-code-not-real&type=recovery",
    { headers: true },
  );
  report.cases.apiFakeCode = {
    status: r.status,
    ...analyzeLocation(r.location),
    expect: "redirect /reinitialiser?erreur=lien without Production host",
    pass:
      r.status >= 300 &&
      r.status < 400 &&
      /erreur=lien/.test(r.location || "") &&
      !/commercia-ai\.com/i.test(r.location || ""),
  };
}

// 4) API fake token_hash → erreur=lien
{
  const r = vercelCurl(
    DEPLOYMENT,
    "/api/auth/recuperation?token_hash=e2e-fake-hash&type=recovery",
    { headers: true },
  );
  report.cases.apiFakeTokenHash = {
    status: r.status,
    ...analyzeLocation(r.location),
    pass:
      r.status >= 300 &&
      r.status < 400 &&
      /erreur=lien/.test(r.location || ""),
  };
}

// 5) Signup failure destination
{
  const r = vercelCurl(
    DEPLOYMENT,
    "/api/auth/recuperation?code=e2e-fake&type=signup",
    { headers: true },
  );
  report.cases.apiFakeSignupCode = {
    status: r.status,
    ...analyzeLocation(r.location),
    pass: /\/connexion\?erreur=lien/.test(r.location || ""),
  };
}

const passes = Object.values(report.cases).filter((c) => c.pass === true).length;
const explicit = Object.values(report.cases).filter((c) => typeof c.pass === "boolean");
report.summary = {
  explicitCases: explicit.length,
  pass: explicit.filter((c) => c.pass).length,
  fail: explicit.filter((c) => !c.pass).length,
  landingHasNewClient:
    report.cases.landingPage?.deployment?.hasClientCopy === true,
};

console.log(JSON.stringify(report, null, 2));
process.exit(report.summary.fail === 0 && report.summary.landingHasNewClient ? 0 : 1);
