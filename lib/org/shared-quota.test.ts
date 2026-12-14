import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { concurrentDebits, debitOnce, type QuotaBucket } from "./shared-quota.ts";

describe("shared org quota debit model", () => {
  it("debits exactly once on success", () => {
    const bucket: QuotaBucket = { used: 10, limit: 100 };
    const result = debitOnce(bucket, 1);
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.used, 11);
      assert.equal(result.remaining, 89);
    }
    assert.equal(bucket.used, 11);
  });

  it("rejects when exhausted", () => {
    const bucket: QuotaBucket = { used: 5, limit: 5 };
    const result = debitOnce(bucket);
    assert.equal(result.ok, false);
    assert.equal(bucket.used, 5);
  });

  it("does not debit failed generations", async () => {
    const bucket: QuotaBucket = { used: 0, limit: 3 };
    const outcome = await concurrentDebits(bucket, [
      { succeed: false },
      { succeed: false },
      { succeed: true },
    ]);
    assert.equal(outcome.accepted, 1);
    assert.equal(outcome.rejected, 0);
    assert.equal(outcome.finalUsed, 1);
  });

  it("serializes concurrent collaborators against a shared pool", async () => {
    const bucket: QuotaBucket = { used: 0, limit: 5 };
    const attempts = Array.from({ length: 12 }, () => ({ succeed: true as const }));
    const outcome = await concurrentDebits(bucket, attempts);
    assert.equal(outcome.accepted, 5);
    assert.equal(outcome.rejected, 7);
    assert.equal(outcome.finalUsed, 5);
  });

  it("rejects invalid amounts", () => {
    const bucket: QuotaBucket = { used: 0, limit: 10 };
    assert.equal(debitOnce(bucket, 0).ok, false);
    assert.equal(debitOnce(bucket, -1).ok, false);
    assert.equal(bucket.used, 0);
  });
});
