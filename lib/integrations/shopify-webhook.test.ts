import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { normalizeShopifyWebhookShop, verifyShopifyWebhookHmac } from "./shopify-webhook.ts";

test("shopify webhook HMAC accepts valid signature", () => {
  const secret = "test-shopify-secret";
  const raw = Buffer.from('{"id":1}', "utf8");
  const hmac = createHmac("sha256", secret).update(raw).digest("base64");
  assert.equal(verifyShopifyWebhookHmac(raw, hmac, secret), true);
  assert.equal(verifyShopifyWebhookHmac(raw, "bad", secret), false);
  assert.equal(verifyShopifyWebhookHmac(raw, hmac, ""), false);
});

test("normalize shop domain is bounded", () => {
  assert.equal(normalizeShopifyWebhookShop("  Shop.Myshopify.COM "), "shop.myshopify.com");
});
