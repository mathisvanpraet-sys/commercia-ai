import assert from "node:assert/strict";
import test from "node:test";
import { plans } from "./catalog.ts";
import { TEXT_QUOTAS, IMAGE_QUOTAS, VIDEO_QUOTAS } from "./billing/plan-access.ts";

test("quotas and prices stay frozen for commercialization", () => {
  assert.equal(TEXT_QUOTAS.free, 5);
  assert.equal(IMAGE_QUOTAS.free, 0);
  assert.equal(VIDEO_QUOTAS.free, 0);
  assert.equal(TEXT_QUOTAS.premium, 80);
  assert.equal(IMAGE_QUOTAS.premium, 20);
  assert.equal(TEXT_QUOTAS.pro, 300);
  assert.equal(IMAGE_QUOTAS.pro, 50);
  assert.equal(VIDEO_QUOTAS.pro, 5);
  assert.equal(TEXT_QUOTAS.business, 1000);
  assert.equal(IMAGE_QUOTAS.business, 150);
  assert.equal(VIDEO_QUOTAS.business, 20);

  const byId = Object.fromEntries(plans.map((p) => [p.id, p]));
  assert.equal(byId.free.price, "0 €");
  assert.equal(byId.premium.price, "59,90 €");
  assert.equal(byId.pro.price, "149,90 €");
  assert.equal(byId.business.price, "299,90 €");
});

test("video and Shopify are upcoming not fake feature checkmarks", () => {
  const pro = plans.find((p) => p.id === "pro");
  const business = plans.find((p) => p.id === "business");
  assert.ok(pro?.upcoming?.some((line) => /vidéo/i.test(line)));
  assert.ok(business?.upcoming?.some((line) => /Shopify/i.test(line)));
  assert.ok(pro?.upcoming?.length);
  assert.ok(!pro?.features.some((line) => /dès activation du fournisseur/i.test(line)));
  assert.ok(!business?.features.some((line) => /dès activation de l'app/i.test(line)));
});
