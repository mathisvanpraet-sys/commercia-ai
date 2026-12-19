import assert from "node:assert/strict";
import test from "node:test";
import { TEXT_QUOTAS, IMAGE_QUOTAS, VIDEO_QUOTAS } from "./billing/plan-access.ts";
import { buildPlanTestMatrix, campaignSaveAllowed } from "./preview-test-matrix.ts";

test("plan matrix keeps Free locked out of premium studios", () => {
  const rows = Object.fromEntries(buildPlanTestMatrix().map((row) => [row.plan, row]));
  assert.equal(rows.free.design, "locked");
  assert.equal(rows.free.plv, "locked");
  assert.equal(rows.free.campaigns, "locked");
  assert.equal(rows.free.business, "locked");
  assert.equal(rows.free.social, "allowed");
  assert.equal(rows.premium.design, "allowed");
  assert.equal(rows.premium.plv, "allowed");
  assert.equal(rows.premium.campaigns, "partial");
  assert.equal(rows.premium.calendar, "locked");
  assert.equal(rows.pro.calendar, "partial");
  assert.equal(rows.pro.video, "partial");
  assert.equal(rows.business.business, "partial");
  assert.equal(campaignSaveAllowed("free"), false);
  assert.equal(campaignSaveAllowed("premium"), true);
});

test("frozen quotas remain the subscription baseline", () => {
  assert.deepEqual(TEXT_QUOTAS, { free: 5, premium: 80, pro: 300, business: 1000 });
  assert.deepEqual(IMAGE_QUOTAS, { free: 0, premium: 20, pro: 50, business: 150 });
  assert.deepEqual(VIDEO_QUOTAS, { free: 0, premium: 0, pro: 5, business: 20 });
});
