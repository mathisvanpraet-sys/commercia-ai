import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  isStripeWebhookPath,
  queryBypassPresent,
  shouldRejectQueryBypass,
} from "./webhook-bypass-lock.ts";

test("query bypass is accepted only on the Stripe webhook path", () => {
  const params = new URLSearchParams("x-vercel-protection-bypass=placeholder");
  assert.equal(queryBypassPresent(params), true);
  assert.equal(isStripeWebhookPath("/api/billing/webhook"), true);
  assert.equal(shouldRejectQueryBypass("/api/billing/webhook", params), false);
  assert.equal(shouldRejectQueryBypass("/dashboard", params), true);
  assert.equal(shouldRejectQueryBypass("/api/generate", params), true);
  assert.equal(shouldRejectQueryBypass("/api/billing/checkout", params), true);
  assert.equal(shouldRejectQueryBypass("/", params), true);
});

test("requests without query bypass are not rejected by the lock", () => {
  const params = new URLSearchParams();
  assert.equal(shouldRejectQueryBypass("/dashboard", params), false);
  assert.equal(shouldRejectQueryBypass("/api/billing/webhook", params), false);
});

test("proxy source enforces the webhook-only query bypass lock", async () => {
  const src = await readFile(new URL("../../proxy.ts", import.meta.url), "utf8");
  assert.match(src, /shouldRejectQueryBypass/);
  assert.match(src, /x-vercel-protection-bypass/);
  assert.match(src, /isStripeWebhookPath/);
});
