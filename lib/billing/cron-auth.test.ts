import assert from "node:assert/strict";
import test from "node:test";
import {
  authorizeCronRequest,
  CRON_SECRET_MIN_LENGTH,
  probeCronAuth,
} from "./cron-auth.ts";

const secret = "c".repeat(CRON_SECRET_MIN_LENGTH);

function req(authorization?: string) {
  const headers = new Headers();
  if (authorization !== undefined) headers.set("authorization", authorization);
  return new Request("https://example.test/api/billing/expire-graces", {
    method: "GET",
    headers,
  });
}

test("CRON_SECRET trop court → refusé", () => {
  assert.equal(authorizeCronRequest(req(`Bearer short`), "short"), false);
});

test("CRON_SECRET absent → refusé", () => {
  assert.equal(authorizeCronRequest(req("Bearer anything"), ""), false);
  assert.equal(authorizeCronRequest(req("Bearer anything"), undefined), false);
});

test("GET sans Authorization → 401 logique (false)", () => {
  assert.equal(authorizeCronRequest(req(), secret), false);
});

test("GET avec mauvais secret → refusé", () => {
  assert.equal(authorizeCronRequest(req(`Bearer ${"x".repeat(16)}`), secret), false);
});

test("GET avec bon Bearer → accepté", () => {
  assert.equal(authorizeCronRequest(req(`Bearer ${secret}`), secret), true);
});

test("Préfixe Bearer obligatoire", () => {
  assert.equal(authorizeCronRequest(req(secret), secret), false);
});

test("bearer vs Bearer (casse) → refusé (timingSafeEqual exact)", () => {
  assert.equal(authorizeCronRequest(req(`bearer ${secret}`), secret), false);
});

test("espaces trim côté secret et header → accepté", () => {
  assert.equal(
    authorizeCronRequest(req(`  Bearer ${secret}  `), `  ${secret}  `),
    true,
  );
});

test("longueur différente → refusé sans throw", () => {
  assert.equal(
    authorizeCronRequest(req(`Bearer ${secret}x`), secret),
    false,
  );
});

test("probe: secret absent / court", () => {
  const p1 = probeCronAuth(req(`Bearer ${secret}`), "");
  assert.deepEqual(p1, {
    secretConfigured: false,
    secretLengthValid: false,
    bearerProvided: true,
    authorizationFormatValid: true,
  });
  const p2 = probeCronAuth(req(`Bearer ${secret}`), "short");
  assert.deepEqual(p2, {
    secretConfigured: true,
    secretLengthValid: false,
    bearerProvided: true,
    authorizationFormatValid: true,
  });
});

test("probe: header absent (client n'a pas envoyé Authorization)", () => {
  const p = probeCronAuth(req(), secret);
  assert.deepEqual(p, {
    secretConfigured: true,
    secretLengthValid: true,
    bearerProvided: false,
    authorizationFormatValid: false,
  });
});

test("probe: format Bearer invalide", () => {
  const p = probeCronAuth(req(secret), secret);
  assert.deepEqual(p, {
    secretConfigured: true,
    secretLengthValid: true,
    bearerProvided: true,
    authorizationFormatValid: false,
  });
});

test("probe: tout valide côté format (mismatch secret possible)", () => {
  const p = probeCronAuth(req(`Bearer ${"x".repeat(16)}`), secret);
  assert.deepEqual(p, {
    secretConfigured: true,
    secretLengthValid: true,
    bearerProvided: true,
    authorizationFormatValid: true,
  });
  assert.equal(authorizeCronRequest(req(`Bearer ${"x".repeat(16)}`), secret), false);
});
