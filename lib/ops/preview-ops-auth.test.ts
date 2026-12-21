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

test("Preview ops routes authorize before revealing host or env diagnostics", async () => {
  for (const rel of routes) {
    const src = await readFile(new URL(rel, import.meta.url), "utf8");
    assert.doesNotMatch(src, /refusing_non_preview_host", host/);
    const handlers = [...src.matchAll(/export async function (GET|POST)\(request: Request\) \{([\s\S]*?)\n\}/g)];
    assert.ok(handlers.length > 0, rel);
    for (const match of handlers) {
      const body = match[2];
      const authAt = body.indexOf("authorize");
      const previewAt = body.indexOf("previewOnly()");
      assert.ok(authAt >= 0, `${rel} ${match[1]} missing authorize`);
      if (previewAt >= 0) {
        assert.ok(authAt < previewAt, `${rel} ${match[1]} must authorize before previewOnly`);
      }
    }
  }
});
