import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { AUTH_CALLBACK_PATH } from "./redirects.ts";

test("register and verification emailRedirectTo both use AUTH_CALLBACK_PATH signup", async () => {
  const register = await readFile(
    new URL("../../app/api/auth/register/route.ts", import.meta.url),
    "utf8",
  );
  const verification = await readFile(
    new URL("../../app/api/auth/verification/route.ts", import.meta.url),
    "utf8",
  );
  const forgot = await readFile(
    new URL("../../app/api/auth/forgot/route.ts", import.meta.url),
    "utf8",
  );
  assert.match(register, /authSignupRedirectTo/);
  assert.match(verification, /authSignupRedirectTo/);
  assert.match(forgot, /authRecoveryRedirectTo/);
  assert.doesNotMatch(verification, /\/connexion/);
  assert.equal(AUTH_CALLBACK_PATH, "/auth/recuperation");
});
