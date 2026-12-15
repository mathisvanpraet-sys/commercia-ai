import assert from "node:assert/strict";
import test from "node:test";
import { authErrorMessage } from "./errors.ts";

test("authErrorMessage maps confirmation and credentials", () => {
  assert.match(authErrorMessage("email_not_confirmed", ""), /Confirmez/);
  assert.match(authErrorMessage("invalid_credentials", ""), /incorrect/);
  assert.match(authErrorMessage("user_already_exists", ""), /existe déjà/);
});

test("authErrorMessage maps email rate limits", () => {
  assert.match(authErrorMessage("over_email_send_rate_limit", ""), /Trop d'e-mails/);
  assert.match(
    authErrorMessage(undefined, "For security purposes, you can only request this after 60 seconds"),
    /Trop/,
  );
});
