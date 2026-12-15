import assert from "node:assert/strict";
import test from "node:test";
import {
  assertShopifyPublishHumanConfirm,
  isShopifyLiveWriteEnabled,
  SHOPIFY_PUBLISH_CONFIRM_PHRASE,
} from "./shopify-publish.ts";

test("human confirm requires exact phrase", () => {
  assert.equal(assertShopifyPublishHumanConfirm({ confirm: true, confirmPhrase: "nope" }).ok, false);
  assert.equal(
    assertShopifyPublishHumanConfirm({
      confirm: true,
      confirmPhrase: SHOPIFY_PUBLISH_CONFIRM_PHRASE,
    }).ok,
    true,
  );
  assert.equal(assertShopifyPublishHumanConfirm({ confirm: false, confirmPhrase: SHOPIFY_PUBLISH_CONFIRM_PHRASE }).ok, false);
});

test("live write requires both env flags", () => {
  const prevPublish = process.env.SHOPIFY_PUBLISH_ENABLED;
  const prevLive = process.env.SHOPIFY_LIVE_WRITE;
  delete process.env.SHOPIFY_PUBLISH_ENABLED;
  delete process.env.SHOPIFY_LIVE_WRITE;
  assert.equal(isShopifyLiveWriteEnabled(), false);
  process.env.SHOPIFY_PUBLISH_ENABLED = "1";
  assert.equal(isShopifyLiveWriteEnabled(), false);
  process.env.SHOPIFY_LIVE_WRITE = "1";
  assert.equal(isShopifyLiveWriteEnabled(), true);
  if (prevPublish === undefined) delete process.env.SHOPIFY_PUBLISH_ENABLED;
  else process.env.SHOPIFY_PUBLISH_ENABLED = prevPublish;
  if (prevLive === undefined) delete process.env.SHOPIFY_LIVE_WRITE;
  else process.env.SHOPIFY_LIVE_WRITE = prevLive;
});
