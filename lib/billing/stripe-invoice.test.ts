import assert from "node:assert/strict";
import test from "node:test";
import {
  priceIdFromSubscription,
  refId,
  subscriptionIdFromInvoice,
} from "./stripe-refs.ts";

test("refId accepts string or object id", () => {
  assert.equal(refId("cus_1"), "cus_1");
  assert.equal(refId({ id: "sub_1" }), "sub_1");
  assert.equal(refId(null), null);
});

test("subscriptionIdFromInvoice prefers parent.subscription_details then legacy field", () => {
  assert.equal(
    subscriptionIdFromInvoice({
      parent: { subscription_details: { subscription: "sub_parent" } },
    }),
    "sub_parent",
  );
  assert.equal(
    subscriptionIdFromInvoice({
      subscription: "sub_legacy",
    }),
    "sub_legacy",
  );
  assert.equal(
    subscriptionIdFromInvoice({
      parent: { subscription_details: { subscription: { id: "sub_obj" } } },
    }),
    "sub_obj",
  );
  assert.equal(subscriptionIdFromInvoice({}), null);
});

test("priceIdFromSubscription reads first item price", () => {
  assert.equal(
    priceIdFromSubscription({ items: { data: [{ price: "price_abc" }] } }),
    "price_abc",
  );
  assert.equal(
    priceIdFromSubscription({ items: { data: [{ price: { id: "price_obj" } }] } }),
    "price_obj",
  );
  assert.equal(priceIdFromSubscription({ items: { data: [] } }), null);
});
