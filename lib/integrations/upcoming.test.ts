import assert from "node:assert/strict";
import test from "node:test";
import { isToolOperational } from "../billing/plan-access.ts";
import { listGatedIntegrations } from "./upcoming.ts";

test("video and shopify stay non-operational until wired", () => {
  assert.equal(isToolOperational("videos"), false);
  assert.equal(isToolOperational("shopify"), false);
  const list = listGatedIntegrations();
  assert.equal(list.length, 2);
  assert.ok(list.every((item) => item.status === "gated"));
  assert.ok(list.every((item) => item.blockers.length > 0));
});
