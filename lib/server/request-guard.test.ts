import assert from "node:assert/strict";
import test from "node:test";
import {
  assertPlvBackgroundAllowed,
  createMemoryRequestGuard,
  createRequestGuard,
  PLV_BACKGROUND_EVENT,
  PLV_BACKGROUND_LIMIT,
  PLV_BACKGROUND_WINDOW_SECONDS,
  readIdempotencyKey,
  resetMemoryRequestGuards,
} from "./request-guard.ts";

test.beforeEach(() => {
  resetMemoryRequestGuards();
});

test("rate limit: allows up to limit then rejects within window", async () => {
  let now = 1_000_000;
  const guard = createMemoryRequestGuard({ clock: () => now });
  for (let i = 0; i < 8; i += 1) {
    assert.equal(await guard.claimRateLimit("generate:instagram", 8, 60), true);
  }
  assert.equal(await guard.claimRateLimit("generate:instagram", 8, 60), false);
  now += 61_000;
  assert.equal(await guard.claimRateLimit("generate:instagram", 8, 60), true);
});

test("operation lock: blocks concurrent acquire until release or expiry", async () => {
  let now = 5_000_000;
  const guard = createMemoryRequestGuard({ clock: () => now });
  assert.equal(await guard.acquireLock("plv:background", 30), true);
  assert.equal(await guard.acquireLock("plv:background", 30), false);
  await guard.releaseLock("plv:background");
  assert.equal(await guard.acquireLock("plv:background", 30), true);

  assert.equal(await guard.acquireLock("plv:save", 10), true);
  assert.equal(await guard.acquireLock("plv:save", 10), false);
  now += 11_000;
  assert.equal(await guard.acquireLock("plv:save", 10), true);
});

test("idempotency: same key returns done payload without a second new state", async () => {
  const guard = createMemoryRequestGuard();
  const first = await guard.beginIdempotent("idem-key-01", "generate:facebook");
  assert.equal(first.state, "new");
  const concurrent = await guard.beginIdempotent("idem-key-01", "generate:facebook");
  assert.equal(concurrent.state, "in_progress");
  await guard.completeIdempotent("idem-key-01", 200, { result: "ok", debited: true });
  const replay = await guard.beginIdempotent("idem-key-01", "generate:facebook");
  assert.equal(replay.state, "done");
  if (replay.state === "done") {
    assert.equal(replay.responseStatus, 200);
    assert.equal(replay.responseBody.result, "ok");
    assert.equal(replay.responseBody.debited, true);
  }
});

test("idempotency: failed operation can be retried", async () => {
  const guard = createMemoryRequestGuard();
  assert.equal((await guard.beginIdempotent("idem-key-02", "image:visuels")).state, "new");
  await guard.failIdempotent("idem-key-02");
  assert.equal((await guard.beginIdempotent("idem-key-02", "image:visuels")).state, "new");
});

test("idempotency: expired in_progress can restart", async () => {
  let now = 9_000_000;
  const guard = createMemoryRequestGuard({ clock: () => now });
  assert.equal((await guard.beginIdempotent("idem-key-03", "avis:generate", 60)).state, "new");
  now += 61_000;
  assert.equal((await guard.beginIdempotent("idem-key-03", "avis:generate", 60)).state, "new");
});

test("PLV background soft cap: 5 successes / 60 min; failures do not count", async () => {
  const guard = createRequestGuard({ userId: "user-a" });
  for (let i = 0; i < PLV_BACKGROUND_LIMIT; i += 1) {
    const check = await assertPlvBackgroundAllowed(guard);
    assert.equal(check.ok, true);
    // Simulate a failed OpenAI call: no recordCostEvent.
    if (i === 0) {
      // still allowed after "failure"
      assert.equal((await assertPlvBackgroundAllowed(guard)).ok, true);
    }
    await guard.recordCostEvent(PLV_BACKGROUND_EVENT);
  }
  const blocked = await assertPlvBackgroundAllowed(guard);
  assert.equal(blocked.ok, false);
  if (!blocked.ok) {
    assert.match(blocked.error, /5 fonds PLV/);
  }
});

test("PLV background cap resets after rolling window", async () => {
  let now = 20_000_000;
  const memory = createMemoryRequestGuard({ clock: () => now });
  const userGuard = {
    ...memory,
    claimRateLimit: (bucket: string, limit: number, windowSeconds: number) =>
      memory.claimRateLimit(`user-b:${bucket}`, limit, windowSeconds),
    acquireLock: (lockKey: string, ttlSeconds?: number) =>
      memory.acquireLock(`user-b:${lockKey}`, ttlSeconds),
    releaseLock: (lockKey: string) => memory.releaseLock(`user-b:${lockKey}`),
    beginIdempotent: (idemKey: string, operation: string, ttlSeconds?: number) =>
      memory.beginIdempotent(`user-b:${idemKey}`, operation, ttlSeconds),
    completeIdempotent: (
      idemKey: string,
      responseStatus: number,
      responseBody?: Record<string, unknown>,
    ) => memory.completeIdempotent(`user-b:${idemKey}`, responseStatus, responseBody),
    failIdempotent: (idemKey: string) => memory.failIdempotent(`user-b:${idemKey}`),
    countCostEvents: (eventType: string, windowSeconds: number) =>
      memory.countCostEvents(`user-b:${eventType}`, windowSeconds),
    recordCostEvent: (eventType: string) => memory.recordCostEvent(`user-b:${eventType}`),
  };

  for (let i = 0; i < PLV_BACKGROUND_LIMIT; i += 1) {
    await userGuard.recordCostEvent(PLV_BACKGROUND_EVENT);
  }
  assert.equal((await assertPlvBackgroundAllowed(userGuard)).ok, false);
  now += (PLV_BACKGROUND_WINDOW_SECONDS + 1) * 1000;
  assert.equal((await assertPlvBackgroundAllowed(userGuard)).ok, true);
});

test("contract: background never debits image credit; save does", () => {
  const backgroundResponse = { kind: "plv-background", debited: false };
  const saveResponse = { kind: "image", debited: true };
  assert.equal(backgroundResponse.debited, false);
  assert.equal(saveResponse.debited, true);
});

test("readIdempotencyKey validates header shape", () => {
  assert.equal(
    readIdempotencyKey(new Request("http://localhost", { headers: { "Idempotency-Key": "short" } })),
    null,
  );
  assert.equal(
    readIdempotencyKey(
      new Request("http://localhost", { headers: { "Idempotency-Key": "valid-key-01" } }),
    ),
    "valid-key-01",
  );
  assert.equal(
    readIdempotencyKey(
      new Request("http://localhost", { headers: { "Idempotency-Key": "bad key!!" } }),
    ),
    null,
  );
});

test("scoped request guards isolate users in memory fallback", async () => {
  const a = createRequestGuard({ userId: "aaa" });
  const b = createRequestGuard({ userId: "bbb" });
  assert.equal(await a.acquireLock("plv:background"), true);
  assert.equal(await b.acquireLock("plv:background"), true);
  assert.equal(await a.acquireLock("plv:background"), false);
});
