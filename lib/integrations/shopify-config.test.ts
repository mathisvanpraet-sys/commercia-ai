import assert from "node:assert/strict";
import test from "node:test";
import {
  isShopifyAppConfigured,
  normalizeShopDomain,
  shopifyCallbackUrl,
} from "./shopify-config.ts";
import { encryptSecret, decryptSecret } from "./shopify-crypto.ts";

test("normalizeShopDomain", () => {
  assert.equal(normalizeShopDomain("Ma-Boutique"), "ma-boutique.myshopify.com");
  assert.equal(normalizeShopDomain("https://x.myshopify.com/"), "x.myshopify.com");
  assert.equal(normalizeShopDomain("bad domain"), null);
});

test("shopifyCallbackUrl", () => {
  assert.equal(
    shopifyCallbackUrl("https://example.vercel.app/"),
    "https://example.vercel.app/api/shopify/callback",
  );
});

test("isShopifyAppConfigured requires id+secret+enc key", () => {
  const a = process.env.SHOPIFY_CLIENT_ID;
  const b = process.env.SHOPIFY_CLIENT_SECRET;
  const c = process.env.SHOPIFY_TOKEN_ENCRYPTION_KEY;
  delete process.env.SHOPIFY_CLIENT_ID;
  delete process.env.SHOPIFY_CLIENT_SECRET;
  delete process.env.SHOPIFY_TOKEN_ENCRYPTION_KEY;
  assert.equal(isShopifyAppConfigured(), false);
  process.env.SHOPIFY_CLIENT_ID = "id";
  process.env.SHOPIFY_CLIENT_SECRET = "secret";
  process.env.SHOPIFY_TOKEN_ENCRYPTION_KEY = "x".repeat(32);
  assert.equal(isShopifyAppConfigured(), true);
  if (a === undefined) delete process.env.SHOPIFY_CLIENT_ID;
  else process.env.SHOPIFY_CLIENT_ID = a;
  if (b === undefined) delete process.env.SHOPIFY_CLIENT_SECRET;
  else process.env.SHOPIFY_CLIENT_SECRET = b;
  if (c === undefined) delete process.env.SHOPIFY_TOKEN_ENCRYPTION_KEY;
  else process.env.SHOPIFY_TOKEN_ENCRYPTION_KEY = c;
});

test("encrypt/decrypt roundtrip", () => {
  const prev = process.env.SHOPIFY_TOKEN_ENCRYPTION_KEY;
  process.env.SHOPIFY_TOKEN_ENCRYPTION_KEY = "test-encryption-key-32chars-min!!";
  const cipher = encryptSecret("shpat_test_token_value");
  assert.notEqual(cipher, "shpat_test_token_value");
  assert.equal(decryptSecret(cipher), "shpat_test_token_value");
  if (prev === undefined) delete process.env.SHOPIFY_TOKEN_ENCRYPTION_KEY;
  else process.env.SHOPIFY_TOKEN_ENCRYPTION_KEY = prev;
});
