import assert from "node:assert/strict";
import test from "node:test";
import { claimIpRateLimit, resetIpRateLimits } from "./ip-rate-limit.ts";

test("ip rate limit caps bursts", () => {
  resetIpRateLimits();
  assert.equal(claimIpRateLimit("t:1", 2, 60), true);
  assert.equal(claimIpRateLimit("t:1", 2, 60), true);
  assert.equal(claimIpRateLimit("t:1", 2, 60), false);
  resetIpRateLimits();
});
