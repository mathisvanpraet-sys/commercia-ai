import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("auth form offers confirmation resend on register and unconfirmed login", async () => {
  const src = await readFile(new URL("../../components/auth-form.tsx", import.meta.url), "utf8");
  assert.match(src, /resendSignupVerification/);
  assert.match(src, /needsConfirmationResend/);
  assert.match(src, /isUnconfirmedLoginError|Confirmez votre e-mail/);
  assert.match(src, /fetchAccountDetailed/);
  assert.match(src, /confirme/);
  assert.match(src, /5 textes/);
  assert.match(src, /ageConfirmed/);
  assert.match(src, /18 ans ou plus/);
});

test("forgot-password page explains soft-launch SMTP suspension", async () => {
  const src = await readFile(
    new URL("../../app/mot-de-passe-oublie/page.tsx", import.meta.url),
    "utf8",
  );
  assert.match(src, /réinitialisation|lien/i);
  assert.match(src, /\/api\/auth\/forgot/);
  assert.doesNotMatch(src, /temporairement suspendu/);
});
