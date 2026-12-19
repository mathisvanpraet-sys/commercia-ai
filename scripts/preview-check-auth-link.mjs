/**
 * Validate an Auth email link without printing the token.
 * Usage: node scripts/preview-check-auth-link.mjs --url "<link>"
 */
const idx = process.argv.indexOf("--url");
const raw = idx >= 0 ? process.argv[idx + 1] : "";
if (!raw) {
  console.log(JSON.stringify({ ok: false, error: "missing --url" }));
  process.exit(1);
}
const url = new URL(raw.trim());
const host = url.hostname.toLowerCase();
const token = url.searchParams.get("token") || url.searchParams.get("token_hash") || "";
const redirectTo = url.searchParams.get("redirect_to");
let redirectHost = null;
let redirectPath = null;
try {
  if (redirectTo) {
    const r = new URL(redirectTo);
    redirectHost = r.hostname.toLowerCase();
    redirectPath = r.pathname;
  }
} catch {
  /* ignore */
}
const report = {
  host,
  path: url.pathname,
  type: url.searchParams.get("type"),
  tokenKind: token.startsWith("pkce_") ? "pkce" : token ? "otp_or_hash" : "missing",
  redirectHost,
  redirectPath,
  redirectIsPreview: Boolean(redirectHost && redirectHost.endsWith(".vercel.app")),
  redirectIsProduction: Boolean(
    redirectHost && /(^|\.)commercia-ai\.com$/i.test(redirectHost),
  ),
  previewProject: host === "livffvwtlwlyrfqetbwz.supabase.co",
};
report.ok =
  report.previewProject &&
  report.redirectIsPreview &&
  !report.redirectIsProduction &&
  String(redirectPath || "").includes("/auth/recuperation");
console.log(JSON.stringify(report, null, 2));
process.exit(report.ok ? 0 : 1);
