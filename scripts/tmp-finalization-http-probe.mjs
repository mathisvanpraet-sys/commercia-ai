/**
 * Finalization HTTP probe for Preview — no secrets printed.
 *   PREVIEW_DEPLOYMENT_URL=https://… node scripts/tmp-finalization-http-probe.mjs
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const DEPLOYMENT = (process.env.PREVIEW_DEPLOYMENT_URL || "").trim();
if (!DEPLOYMENT) {
  console.log(JSON.stringify({ ok: false, error: "PREVIEW_DEPLOYMENT_URL required" }));
  process.exit(1);
}
if (/syptbvgoahwbhxqotmdr|production/i.test(DEPLOYMENT)) {
  console.log(JSON.stringify({ ok: false, error: "refusing_production_looking_url" }));
  process.exit(1);
}

const WORK = mkdtempSync(join(tmpdir(), "final-http-"));

function vercelCurl(path, { method = "GET", data, follow = true } = {}) {
  const bodyFile = join(WORK, `b-${Math.random().toString(16).slice(2)}.json`);
  const outFile = join(WORK, `o-${Math.random().toString(16).slice(2)}.txt`);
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
    "--output",
    outFile,
    "--write-out",
    "%{http_code}",
  ];
  if (!follow) args.push("--max-redirs", "0");
  if (data !== undefined) {
    args.push("--header", "Content-Type: application/json");
    args.push("--data-binary", `@${bodyFile}`);
  }
  const res = spawnSync("npx", args, {
    encoding: "utf8",
    shell: true,
    cwd: process.cwd(),
    maxBuffer: 8 * 1024 * 1024,
    windowsHide: true,
  });
  const body = existsSync(outFile) ? readFileSync(outFile, "utf8") : "";
  let json = null;
  try {
    json = JSON.parse(body);
  } catch {
    json = null;
  }
  const status = Number(`${res.stdout || ""}`.match(/(\d{3})\s*$/)?.[1] || 0);
  return {
    path,
    method,
    status,
    error: typeof json?.error === "string" ? json.error.slice(0, 120) : null,
    via: json?.via ?? null,
    mode: json?.mode ?? json?.stripeMode ?? null,
    hasHtml: /<!doctype html|<html/i.test(body),
    bodyLen: body.length,
  };
}

const pages = [
  "/",
  "/inscription",
  "/connexion",
  "/tarifs",
  "/mot-de-passe-oublie",
  "/verifier-email",
  "/reinitialiser",
  "/outils/instagram",
  "/outils/videos",
  "/outils/shopify",
  "/outils/calendrier",
  "/outils/assistant",
];

const results = {
  deployment: DEPLOYMENT,
  pages: pages.map((p) => vercelCurl(p, { follow: false })),
  dashboardGate: vercelCurl("/dashboard", { follow: false }),
  opsStripe: vercelCurl("/api/ops/stripe-env"),
  opsSupabase: vercelCurl("/api/ops/supabase-env"),
  checkoutUnauth: vercelCurl("/api/billing/checkout", {
    method: "POST",
    data: { plan: "premium" },
  }),
  portalUnauth: vercelCurl("/api/billing/portal", { method: "POST", data: {} }),
};

const pageOk = results.pages.every((p) => p.status === 200 || p.status === 307 || p.status === 308);
const dashOk = results.dashboardGate.status === 307 || results.dashboardGate.status === 401;
const opsOk = results.opsStripe.status === 401 && results.opsSupabase.status === 401;
function unauthOk(r) {
  if (r.status === 401 || r.status === 403) return true;
  // vercel curl sometimes drops write-out status; body still carries the gate.
  return /Connectez-vous/i.test(String(r.error || ""));
}
const billingGateOk = unauthOk(results.checkoutUnauth) && unauthOk(results.portalUnauth);

results.summary = {
  pagesOk: pageOk,
  dashboardGateOk: dashOk,
  opsUnauthorizedOk: opsOk,
  billingUnauthOk: billingGateOk,
  ok: pageOk && dashOk && opsOk && billingGateOk,
};

console.log(JSON.stringify(results, null, 2));
process.exit(results.summary.ok ? 0 : 2);
