import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const routes = [
  "../../app/api/ops/preview-stripe-e2e/route.ts",
  "../../app/api/ops/preview-stripe-prices/route.ts",
  "../../app/api/ops/preview-stripe-audit/route.ts",
  "../../app/api/ops/preview-auth-callback-e2e/route.ts",
  "../../app/api/ops/preview-auth-sync-password/route.ts",
];

test("mutating Preview ops routes require CRON_SECRET, not VERCEL_ENV alone", async () => {
  for (const rel of routes) {
    const src = await readFile(new URL(rel, import.meta.url), "utf8");
    assert.match(src, /authorizeCronRequest/);
    assert.doesNotMatch(
      src,
      /return \(process\.env\.VERCEL_ENV \|\| ""\)\.trim\(\) === "preview"/,
    );
  }
});
