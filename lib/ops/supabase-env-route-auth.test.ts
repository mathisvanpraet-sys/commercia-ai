import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  authorizeCronRequest,
  CRON_SECRET_MIN_LENGTH,
} from "../billing/cron-auth.ts";

/**
 * Contract for GET /api/ops/supabase-env and /api/ops/stripe-env 401 body.
 * Unauthorized callers get a generic error only — no authProbe config flags.
 * Kept in lib/ so node:test can run without Next `@/` path aliases.
 */
function unauthorizedBody(request: Request, secret: string | undefined) {
  const authorized = authorizeCronRequest(request, secret);
  return {
    authorized,
    status: authorized ? 200 : 401,
    body: authorized ? null : { error: "Non autorisé." },
  };
}

const secret = "q".repeat(CRON_SECRET_MIN_LENGTH);

function req(authorization?: string) {
  const headers = new Headers();
  if (authorization !== undefined) headers.set("authorization", authorization);
  return new Request("https://example.test/api/ops/supabase-env", {
    method: "GET",
    headers,
  });
}

test("401 contract: mismatch → generic error, no authProbe", () => {
  const out = unauthorizedBody(req(`Bearer ${"z".repeat(16)}`), secret);
  assert.equal(out.status, 401);
  assert.deepEqual(out.body, { error: "Non autorisé." });
  assert.equal(JSON.stringify(out.body).includes(secret), false);
  assert.equal(JSON.stringify(out.body).includes("authProbe"), false);
  assert.equal(JSON.stringify(out.body).includes("secretConfigured"), false);
});

test("401 contract: header manquant → generic error, no authProbe", () => {
  const out = unauthorizedBody(req(), secret);
  assert.equal(out.status, 401);
  assert.deepEqual(out.body, { error: "Non autorisé." });
});

test("401 contract: CRON_SECRET absent Preview → generic error, no secretConfigured leak", () => {
  const out = unauthorizedBody(req(`Bearer ${secret}`), undefined);
  assert.equal(out.status, 401);
  assert.deepEqual(out.body, { error: "Non autorisé." });
  assert.equal(JSON.stringify(out.body).includes("secretConfigured"), false);
  assert.equal(JSON.stringify(out.body).includes("secretLengthValid"), false);
});

test("ops env routes omit authProbe from unauthorized JSON", async () => {
  for (const rel of ["../../app/api/ops/supabase-env/route.ts", "../../app/api/ops/stripe-env/route.ts"]) {
    const src = await readFile(new URL(rel, import.meta.url), "utf8");
    assert.match(src, /status: 401/);
    assert.match(src, /error: "Non autorisé\."/);
    const start = src.indexOf("if (!authorizeCronRequest(request))");
    const end = src.indexOf("const audit", start);
    assert.ok(start >= 0 && end > start);
    const unauthorizedBlock = src.slice(start, end);
    assert.match(unauthorizedBlock, /\{ error: "Non autorisé\." \}/);
    assert.doesNotMatch(unauthorizedBlock, /authProbe/);
    assert.doesNotMatch(unauthorizedBlock, /secretConfigured/);
    assert.doesNotMatch(unauthorizedBlock, /probeCronAuth/);
  }
});

test("ops env routes omit authProbe from authorized 200 JSON", async () => {
  for (const rel of ["../../app/api/ops/supabase-env/route.ts", "../../app/api/ops/stripe-env/route.ts"]) {
    const src = await readFile(new URL(rel, import.meta.url), "utf8");
    assert.doesNotMatch(src, /authProbe\s*:/);
    assert.doesNotMatch(src, /secretConfigured/);
    assert.doesNotMatch(src, /probeCronAuth/);
  }
});

test("200 path: authorize true quand Bearer exact", () => {
  const out = unauthorizedBody(req(`Bearer ${secret}`), secret);
  assert.equal(out.status, 200);
  assert.equal(out.body, null);
});
