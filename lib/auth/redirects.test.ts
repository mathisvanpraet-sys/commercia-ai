import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { AUTH_CALLBACK_PATH, safeNextPath } from "./redirects.ts";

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
  assert.match(register, /createAuthMailerClient/);
  assert.match(verification, /authSignupRedirectTo/);
  assert.match(verification, /createAuthMailerClient/);
  assert.match(forgot, /authRecoveryRedirectTo/);
  assert.match(forgot, /resetPasswordForEmail/);
  assert.match(forgot, /via:\s*"supabase_auth_smtp_implicit"/);
  assert.match(forgot, /createAuthMailerClient/);
  assert.doesNotMatch(forgot, /createSupabaseServerClient/);
  assert.doesNotMatch(forgot, /auth\.admin\.generateLink/);
  assert.doesNotMatch(forgot, /action_link/);
  assert.doesNotMatch(forgot, /recoveryEmail/);
  assert.doesNotMatch(forgot, /sendMail/);
  assert.doesNotMatch(forgot, /createSupabaseAdminClient/);
  assert.doesNotMatch(forgot, /mailConfig/);
  assert.doesNotMatch(verification, /\/connexion/);
  assert.equal(AUTH_CALLBACK_PATH, "/auth/recuperation");
});

test("safeNextPath keeps on-site query strings and rejects open redirects", () => {
  assert.equal(safeNextPath("/outils/instagram?prefill=1"), "/outils/instagram?prefill=1");
  assert.equal(safeNextPath("//evil.example"), "/dashboard");
  assert.equal(safeNextPath("https://evil.example"), "/dashboard");
  assert.equal(safeNextPath("/\\evil"), "/dashboard");
});
