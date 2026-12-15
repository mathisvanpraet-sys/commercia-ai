/**
 * Apply a non-destructive SQL file to Preview Supabase ONLY.
 *
 * Requires (shell only — never commit):
 *   PREVIEW_SUPABASE_URL=https://livffvwtlwlyrfqetbwz.supabase.co
 *   PREVIEW_SUPABASE_SERVICE_ROLE_KEY=...
 *   PREVIEW_SQL_FILE=supabase/add-shopify-connections-v1.sql
 *
 * Refuses Production host. Does not load .env.local (may point at Prod).
 *
 * Usage:
 *   node scripts/apply-preview-sql.mjs
 *   node scripts/apply-preview-sql.mjs --dry-run
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const PREVIEW_HOST = "livffvwtlwlyrfqetbwz.supabase.co";
const PROD_HOST = "syptbvgoahwbhxqotmdr.supabase.co";

const dryRun = process.argv.includes("--dry-run");
const url = (process.env.PREVIEW_SUPABASE_URL || "").trim();
const key = (process.env.PREVIEW_SUPABASE_SERVICE_ROLE_KEY || "").trim();
const file =
  (process.env.PREVIEW_SQL_FILE || "supabase/fix-org-service-role-grants-v1.sql").trim();

function fail(msg) {
  console.error(`REFUSED: ${msg}`);
  process.exit(1);
}

if (!url || !key) {
  fail(
    "Set PREVIEW_SUPABASE_URL and PREVIEW_SUPABASE_SERVICE_ROLE_KEY in the shell (not .env.local).",
  );
}

let host;
try {
  host = new URL(url).hostname.toLowerCase();
} catch {
  fail("Invalid PREVIEW_SUPABASE_URL");
}

if (host === PROD_HOST) fail("Production Supabase host detected.");
if (host !== PREVIEW_HOST) fail(`Expected Preview host ${PREVIEW_HOST}, got ${host}`);

const sqlPath = resolve(process.cwd(), file);
let sql;
try {
  sql = readFileSync(sqlPath, "utf8");
} catch {
  fail(`Cannot read SQL file: ${file}`);
}

if (/drop\s+table|truncate|delete\s+from/i.test(sql) && !/rollback/i.test(sql.split("\n")[0] || "")) {
  // Soft warn — shopify file has commented rollback only
  console.warn("NOTE: SQL contains drop/truncate/delete tokens (check comments).");
}

console.log(
  JSON.stringify(
    {
      host,
      file,
      dryRun,
      bytes: sql.length,
      action: dryRun ? "dry-run" : "execute-via-pg-meta-or-manual",
    },
    null,
    2,
  ),
);

if (dryRun) {
  console.log("DRY-RUN OK — would apply on Preview only.");
  process.exit(0);
}

// Prefer PostgREST sql via management is unavailable without DB password.
// Use Supabase SQL HTTP if DATABASE_URL preview provided; else print for dashboard paste.
const dbUrl = (process.env.PREVIEW_DATABASE_URL || "").trim();
if (!dbUrl) {
  console.log(
    [
      "No PREVIEW_DATABASE_URL — cannot auto-exec SQL over the wire without DB password.",
      "Safe path: Supabase Dashboard → project livffvwtlwlyrfqetbwz → SQL Editor → paste file.",
      "Or set PREVIEW_DATABASE_URL (Preview only) and re-run.",
      `File ready: ${file}`,
    ].join("\n"),
  );
  process.exit(2);
}

if (new URL(dbUrl).hostname.toLowerCase() !== PREVIEW_HOST && !dbUrl.includes("livffvwtlwlyrfqetbwz")) {
  fail("PREVIEW_DATABASE_URL host is not Preview.");
}

const { Client } = await import("pg").catch(() => ({ Client: null }));
if (!Client) {
  fail("Package 'pg' not installed. Use Dashboard SQL Editor or npm i pg (dev) then retry.");
}

const client = new Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
await client.connect();
try {
  await client.query(sql);
  console.log("APPLIED OK on Preview.");
} finally {
  await client.end();
}
