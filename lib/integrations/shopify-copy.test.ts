import assert from "node:assert/strict";
import test from "node:test";
import { buildShopifyCopyPreview, isShopifyPublishEnabled } from "./shopify-copy.ts";

test("shopify copy preview never claims paid AI", () => {
  const preview = buildShopifyCopyPreview({
    title: "sac toile",
    description: "solide et léger",
    sector: "mode",
  });
  assert.equal(preview.paidAiUsed, false);
  assert.match(preview.notice, /sans IA payante/i);
  assert.ok(preview.after.title.length >= preview.before.title.length);
  assert.ok(preview.changes.includes("title") || preview.changes.includes("description"));
});

test("shopify publish flag defaults off", () => {
  const prev = process.env.SHOPIFY_PUBLISH_ENABLED;
  delete process.env.SHOPIFY_PUBLISH_ENABLED;
  assert.equal(isShopifyPublishEnabled(), false);
  if (prev !== undefined) process.env.SHOPIFY_PUBLISH_ENABLED = prev;
});
