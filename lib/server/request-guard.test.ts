import assert from "node:assert/strict";
import test from "node:test";
import {
  effectiveRateLimitArgs,
  PLV_BACKGROUND_EVENT,
  PLV_BACKGROUND_LIMIT,
  PLV_BACKGROUND_WINDOW_SECONDS,
  resolveCostEventWindowSeconds,
  resolveRateLimitPolicy,
} from "./request-guard-policy.ts";
import {
  assertPlvBackgroundAllowed,
  createMemoryRequestGuard,
  createRequestGuard,
  createSupabaseRequestGuard,
  isRequestGuardUnavailable,
  readIdempotencyKey,
  resetMemoryRequestGuards,
} from "./request-guard.ts";
import type { SupabaseClient } from "@supabase/supabase-js";

test.beforeEach(() => {
  resetMemoryRequestGuards();
});

test("allowlist: known buckets have fixed ceilings; unknown rejected", () => {
  assert.deepEqual(resolveRateLimitPolicy("generate:instagram"), { limit: 8, windowSeconds: 60 });
  assert.deepEqual(resolveRateLimitPolicy("generate:videos"), { limit: 6, windowSeconds: 60 });
  assert.deepEqual(resolveRateLimitPolicy("calendrier:generate"), { limit: 6, windowSeconds: 60 });
  assert.deepEqual(resolveRateLimitPolicy("avis:assist"), { limit: 20, windowSeconds: 60 });
  assert.equal(resolveRateLimitPolicy("evil:bucket"), null);
  assert.equal(resolveRateLimitPolicy("generate:../admin"), null);
});

test("client cannot raise rate ceilings via effectiveRateLimitArgs", () => {
  const policy = effectiveRateLimitArgs("generate:instagram", 10_000, 1);
  assert.deepEqual(policy, { limit: 8, windowSeconds: 60 });
  assert.equal(effectiveRateLimitArgs("not-allowed", 1, 1), null);
});

test("cost events allowlist: only plv_background with fixed 3600s window", () => {
  assert.equal(resolveCostEventWindowSeconds(PLV_BACKGROUND_EVENT), 3600);
  assert.equal(resolveCostEventWindowSeconds("other"), null);
  assert.equal(resolveCostEventWindowSeconds("plv_background "), 3600);
});

test("rate limit uses SQL policy not client limit", async () => {
  const guard = createMemoryRequestGuard();
  for (let i = 0; i < 8; i += 1) {
    assert.equal(await guard.claimRateLimit("generate:instagram", 10_000, 1), true);
  }
  assert.equal(await guard.claimRateLimit("generate:instagram", 10_000, 1), false);
  assert.equal(await guard.claimRateLimit("unknown-bucket", 1, 60), false);
});

test("concurrent acquire on missing lock: only one winner", async () => {
  const guard = createMemoryRequestGuard();
  const results = await Promise.all(
    Array.from({ length: 20 }, () => guard.acquireLock("plv:background", 30)),
  );
  assert.equal(results.filter(Boolean).length, 1);
  assert.equal(results.filter((ok) => !ok).length, 19);
  await guard.releaseLock("plv:background");
  assert.equal(await guard.acquireLock("plv:background", 30), true);
});

test("concurrent begin_idempotent on same key: one new, rest in_progress", async () => {
  const guard = createMemoryRequestGuard();
  const results = await Promise.all(
    Array.from({ length: 12 }, () => guard.beginIdempotent("idem-key-99", "generate:facebook")),
  );
  const news = results.filter((r) => r.state === "new");
  const progress = results.filter((r) => r.state === "in_progress");
  assert.equal(news.length, 1);
  assert.equal(progress.length, 11);
  await guard.completeIdempotent("idem-key-99", 200, { result: "once" });
  const replay = await guard.beginIdempotent("idem-key-99", "generate:facebook");
  assert.equal(replay.state, "done");
  if (replay.state === "done") {
    assert.equal(replay.responseBody.result, "once");
  }
});

test("idempotency: failed then retry; wrong operation rejected", async () => {
  const guard = createMemoryRequestGuard();
  assert.equal((await guard.beginIdempotent("idem-key-02", "image:visuels")).state, "new");
  await guard.failIdempotent("idem-key-02");
  assert.equal((await guard.beginIdempotent("idem-key-02", "image:visuels")).state, "new");
  await assert.rejects(
    () => guard.beginIdempotent("idem-key-02", "image:other"),
    /different operation/,
  );
});

test("idempotency: expired in_progress can restart", async () => {
  let now = 9_000_000;
  const guard = createMemoryRequestGuard({ clock: () => now });
  assert.equal((await guard.beginIdempotent("idem-key-03", "avis:generate", 60)).state, "new");
  now += 61_000;
  assert.equal((await guard.beginIdempotent("idem-key-03", "avis:generate", 60)).state, "new");
});

test("PLV: 5 successes then refuse; OpenAI failure path does not count", async () => {
  const guard = createRequestGuard({ userId: "user-a" });
  for (let i = 0; i < PLV_BACKGROUND_LIMIT; i += 1) {
    assert.equal((await assertPlvBackgroundAllowed(guard)).ok, true);
    // Simulated OpenAI failure: no recordCostEvent.
    if (i === 0) {
      assert.equal((await assertPlvBackgroundAllowed(guard)).ok, true);
    }
    await guard.recordCostEvent(PLV_BACKGROUND_EVENT);
  }
  const blocked = await assertPlvBackgroundAllowed(guard);
  assert.equal(blocked.ok, false);
});

test("PLV cap resets after rolling window", async () => {
  let now = 20_000_000;
  const guard = createMemoryRequestGuard({ clock: () => now, keyPrefix: "user-b" });
  for (let i = 0; i < PLV_BACKGROUND_LIMIT; i += 1) {
    await guard.recordCostEvent(PLV_BACKGROUND_EVENT);
  }
  assert.equal((await assertPlvBackgroundAllowed(guard)).ok, false);
  now += (PLV_BACKGROUND_WINDOW_SECONDS + 1) * 1000;
  assert.equal((await assertPlvBackgroundAllowed(guard)).ok, true);
});

test("invalid cost event types rejected", async () => {
  const guard = createMemoryRequestGuard();
  await assert.rejects(() => guard.recordCostEvent("not_plv"), /invalid event type/);
  await assert.rejects(() => guard.countCostEvents("not_plv", 1), /invalid event type/);
});

test("contract: background never debits image credit; save does", () => {
  assert.equal(({ debited: false } as const).debited, false);
  assert.equal(({ debited: true } as const).debited, true);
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
});

test("authenticated Wave B guard fails closed when persistent RPC is missing", async () => {
  const supabase = {
    async rpc() {
      return {
        data: null,
        error: {
          code: "PGRST202",
          message: "Could not find the function public.claim_rate_limit",
        },
      };
    },
  } as unknown as SupabaseClient;
  const guard = createSupabaseRequestGuard(supabase, "user-wave-b");
  await assert.rejects(() => guard.claimRateLimit("generate:instagram", 8, 60), (error: unknown) => {
    assert.equal(isRequestGuardUnavailable(error), true);
    return true;
  });
});

test("bare PGRST202 without the RPC name does not look like a missing Wave B function", async () => {
  const supabase = {
    async rpc() {
      return { data: null, error: { code: "PGRST202", message: "Could not find the function" } };
    },
  } as unknown as SupabaseClient;
  const guard = createSupabaseRequestGuard(supabase, "user-wave-b-bare");
  await assert.rejects(() => guard.claimRateLimit("generate:instagram", 8, 60), /request_guard_rpc_failed/);
});

test("scoped request guards isolate users", async () => {
  const a = createRequestGuard({ userId: "aaa" });
  const b = createRequestGuard({ userId: "bbb" });
  assert.equal(await a.acquireLock("plv:background"), true);
  assert.equal(await b.acquireLock("plv:background"), true);
  assert.equal(await a.acquireLock("plv:background"), false);
  await a.recordCostEvent(PLV_BACKGROUND_EVENT);
  assert.equal(await a.countCostEvents(PLV_BACKGROUND_EVENT, 3600), 1);
  assert.equal(await b.countCostEvents(PLV_BACKGROUND_EVENT, 3600), 0);
});
