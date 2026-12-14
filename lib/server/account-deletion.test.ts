import assert from "node:assert/strict";
import test from "node:test";
import { ACCOUNT_DELETE_PHRASE } from "./account-deletion-phrase.ts";
import { STRIPE_PAYMENT_GRACE_DAYS } from "../billing/webhook-logic.ts";

test("delete confirmation phrase is exact and non-trivial", () => {
  assert.equal(ACCOUNT_DELETE_PHRASE, "SUPPRIMER MON COMPTE");
  assert.ok(ACCOUNT_DELETE_PHRASE.length >= 16);
});

test("Stripe payment grace remains 7 days (no silent change)", () => {
  assert.equal(STRIPE_PAYMENT_GRACE_DAYS, 7);
});
