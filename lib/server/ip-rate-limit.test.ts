import assert from "node:assert/strict";
import test from "node:test";
import {
  claimMemoryIpRateLimit,
  claimPersistentIpRateLimit,
  hashIpRateKey,
  resetIpRateLimits,
  resolveIpRatePolicy,
  setIpRateLimitClientForTests,
} from "./ip-rate-limit.ts";

test.beforeEach(() => {
  resetIpRateLimits();
});

test("ip rate limit memory helper caps bursts for isolated tests", () => {
  assert.equal(claimMemoryIpRateLimit("t:1", 2, 60), true);
  assert.equal(claimMemoryIpRateLimit("t:1", 2, 60), true);
  assert.equal(claimMemoryIpRateLimit("t:1", 2, 60), false);
});

test("unknown IP buckets are denied and known buckets keep frozen ceilings", () => {
  assert.equal(resolveIpRatePolicy("evil"), null);
  assert.deepEqual(resolveIpRatePolicy("auth:login"), { limit: 20, windowSeconds: 600 });
  assert.deepEqual(resolveIpRatePolicy("billing:checkout"), { limit: 10, windowSeconds: 3600 });
});

test("stored IP keys are SHA-256 hashes, never raw addresses", () => {
  const hash = hashIpRateKey("auth:login", "203.0.113.10");
  assert.equal(hash.length, 64);
  assert.match(hash, /^[0-9a-f]{64}$/);
  assert.doesNotMatch(hash, /203\.0\.113\.10/);
});

test("persistent claim uses RPC and does not treat a missing function as allow", async () => {
  setIpRateLimitClientForTests({
    async rpc() {
      return {
        data: null,
        error: { code: "PGRST202", message: "Could not find the function public.claim_ip_rate_limit" },
      };
    },
  });
  assert.equal(await claimPersistentIpRateLimit("auth:login", "203.0.113.10"), "unavailable");
});

test("bare PGRST205 without the RPC name stays unavailable", async () => {
  setIpRateLimitClientForTests({
    async rpc() {
      return { data: null, error: { code: "PGRST205", message: "Could not find the table in the schema cache" } };
    },
  });
  assert.equal(await claimPersistentIpRateLimit("contact", "203.0.113.10"), "unavailable");
});

test("persistent claim allows only when the RPC returns true", async () => {
  const calls: Record<string, unknown>[] = [];
  setIpRateLimitClientForTests({
    async rpc(fn, args) {
      calls.push({ fn, ...(args ?? {}) });
      return { data: calls.length === 1, error: null };
    },
  });
  assert.equal(await claimPersistentIpRateLimit("auth:login", "203.0.113.10"), "allow");
  assert.equal(await claimPersistentIpRateLimit("auth:login", "203.0.113.10"), "deny");
  assert.equal(calls[0]?.fn, "claim_ip_rate_limit");
  assert.equal(typeof calls[0]?.p_key_hash, "string");
  assert.equal(String(calls[0]?.p_key_hash).includes("203.0.113.10"), false);
});
