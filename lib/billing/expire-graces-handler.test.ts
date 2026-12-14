import assert from "node:assert/strict";
import test from "node:test";
import {
  handleExpireGracesGet,
  type ExpireGracesDeps,
} from "./expire-graces-handler.ts";
import { authorizeCronRequest } from "./cron-auth.ts";

const secret = "preview-cron-secret-ok";

function req(authorization?: string) {
  const headers = new Headers();
  if (authorization) headers.set("authorization", authorization);
  return new Request("https://preview.test/api/billing/expire-graces", {
    method: "GET",
    headers,
  });
}

function deps(overrides: Partial<ExpireGracesDeps> = {}): ExpireGracesDeps {
  let expireCalls = 0;
  const expireResults = [
    { expired: 1, error: null as { code?: string } | null },
    { expired: 0, error: null as { code?: string } | null },
  ];
  return {
    authorize: (request) => authorizeCronRequest(request, secret),
    createAdmin: () => ({}) as NonNullable<ReturnType<ExpireGracesDeps["createAdmin"]>>,
    expire: async () => {
      const result = expireResults[Math.min(expireCalls, expireResults.length - 1)];
      expireCalls += 1;
      return result;
    },
    log: () => undefined,
    ...overrides,
  };
}

test("GET sans secret → 401", async () => {
  const response = await handleExpireGracesGet(req(), deps());
  assert.equal(response.status, 401);
  const body = await response.json();
  assert.equal(body.error, "Non autorisé.");
});

test("GET mauvais secret → 401", async () => {
  const response = await handleExpireGracesGet(req("Bearer wrong-secret-xxxx"), deps());
  assert.equal(response.status, 401);
});

test("GET bon secret → succès", async () => {
  const response = await handleExpireGracesGet(req(`Bearer ${secret}`), deps());
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.ok, true);
  assert.equal(body.expired, 1);
});

test("Deuxième exécution → expired 0 (idempotent)", async () => {
  const d = deps();
  const first = await handleExpireGracesGet(req(`Bearer ${secret}`), d);
  const second = await handleExpireGracesGet(req(`Bearer ${secret}`), d);
  assert.equal((await first.json()).expired, 1);
  assert.equal(second.status, 200);
  assert.equal((await second.json()).expired, 0);
});
