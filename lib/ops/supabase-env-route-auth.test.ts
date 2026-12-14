import assert from "node:assert/strict";
import test from "node:test";
import {
  authorizeCronRequest,
  CRON_SECRET_MIN_LENGTH,
  probeCronAuth,
} from "../billing/cron-auth.ts";

/**
 * Contract for GET /api/ops/supabase-env 401 body (route uses these helpers).
 * Kept in lib/ so node:test can run without Next `@/` path aliases.
 */
function unauthorizedBody(request: Request, secret: string | undefined) {
  const authProbe = probeCronAuth(request, secret);
  const authorized = authorizeCronRequest(request, secret);
  return {
    authorized,
    status: authorized ? 200 : 401,
    body: authorized
      ? null
      : {
          error: "Non autorisé.",
          authProbe,
        },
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

test("401 contract: mismatch → authProbe all true (format OK, secret wrong)", () => {
  const out = unauthorizedBody(req(`Bearer ${"z".repeat(16)}`), secret);
  assert.equal(out.status, 401);
  assert.deepEqual(out.body, {
    error: "Non autorisé.",
    authProbe: {
      secretConfigured: true,
      secretLengthValid: true,
      bearerProvided: true,
      authorizationFormatValid: true,
    },
  });
  assert.equal(JSON.stringify(out.body).includes(secret), false);
});

test("401 contract: header manquant → bearerProvided false", () => {
  const out = unauthorizedBody(req(), secret);
  assert.equal(out.status, 401);
  assert.equal(out.body?.authProbe.bearerProvided, false);
  assert.equal(out.body?.authProbe.authorizationFormatValid, false);
});

test("401 contract: CRON_SECRET absent Preview → secretConfigured false", () => {
  const out = unauthorizedBody(req(`Bearer ${secret}`), undefined);
  assert.equal(out.status, 401);
  assert.equal(out.body?.authProbe.secretConfigured, false);
  assert.equal(out.body?.authProbe.secretLengthValid, false);
  assert.equal(out.body?.authProbe.bearerProvided, true);
});

test("200 path: authorize true quand Bearer exact", () => {
  const out = unauthorizedBody(req(`Bearer ${secret}`), secret);
  assert.equal(out.status, 200);
  assert.equal(out.body, null);
});
