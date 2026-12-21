import assert from "node:assert/strict";
import test from "node:test";
import { isEmailVerifiedForPaidAction } from "./email-verified.ts";

test("unverified non-admin accounts are blocked", () => {
  assert.equal(isEmailVerifiedForPaidAction({ emailVerified: false, isAdmin: false }), false);
});

test("verified users and admins pass", () => {
  assert.equal(isEmailVerifiedForPaidAction({ emailVerified: true, isAdmin: false }), true);
  assert.equal(isEmailVerifiedForPaidAction({ emailVerified: false, isAdmin: true }), true);
});
