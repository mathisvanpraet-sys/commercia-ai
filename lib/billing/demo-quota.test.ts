import assert from "node:assert/strict";
import test from "node:test";
import { shouldConsumeGenerationQuota } from "./demo-quota.ts";

test("demo placeholders do not consume client quota", () => {
  assert.equal(shouldConsumeGenerationQuota({ demo: true }), false);
  assert.equal(shouldConsumeGenerationQuota({ demo: true, admin: false }), false);
});

test("live generations consume quota", () => {
  assert.equal(shouldConsumeGenerationQuota({ demo: false }), true);
});

test("admin test mode always consumes admin test quota", () => {
  assert.equal(shouldConsumeGenerationQuota({ demo: true, admin: true }), true);
  assert.equal(shouldConsumeGenerationQuota({ demo: false, admin: true }), true);
});

test("free demo journey never bills text quota when demo flag is set", () => {
  // Regression: Preview stripe-test used to call record_generation for demo.
  assert.equal(shouldConsumeGenerationQuota({ demo: true, admin: false }), false);
});
