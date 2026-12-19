import assert from "node:assert/strict";
import test from "node:test";
import {
  buildPreviewStripeWebhookUrl,
  inspectWebhookUrl,
} from "./preview-webhook-bypass.ts";

test("preview webhook URL keeps the Stripe path and adds the bypass query", () => {
  const url = buildPreviewStripeWebhookUrl(
    "https://commercia-example.vercel.app",
    "bypass-placeholder-value",
  );
  const parsed = new URL(url);
  assert.equal(parsed.pathname, "/api/billing/webhook");
  assert.equal(parsed.searchParams.get("x-vercel-protection-bypass"), "bypass-placeholder-value");
});

test("inspectWebhookUrl never needs to return the bypass secret", () => {
  const info = inspectWebhookUrl(
    "https://commercia-example.vercel.app/api/billing/webhook?x-vercel-protection-bypass=secret-value",
  );
  assert.equal(info.path, "/api/billing/webhook");
  assert.equal(info.hasBypassQuery, true);
  assert.equal(JSON.stringify(info).includes("secret-value"), false);
});
