import assert from "node:assert/strict";
import test from "node:test";
import { authorizeCronRequest, CRON_SECRET_MIN_LENGTH } from "./cron-auth.ts";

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
