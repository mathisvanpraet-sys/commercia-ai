import assert from "node:assert/strict";
import test from "node:test";
import { AUTH_EMAIL_TEMPLATES } from "./email-templates.ts";

const ENGLISH_DEFAULTS = [
  /Confirm your email/i,
  /Reset your password/i,
  /Follow this link/i,
  /You have been invited/i,
];

test("Auth e-mail templates are French, branded, and keep GoTrue placeholders", () => {
  for (const [id, template] of Object.entries(AUTH_EMAIL_TEMPLATES)) {
    assert.match(template.subject, /Commercia AI/);
    if (id === "reauthentication") assert.match(template.subject, /\{\{ \.Token \}\}/);
    assert.match(template.html, /lang="fr"/);
    assert.match(template.html, /viewport/);
    assert.match(template.html, /Commercia AI/);
    assert.match(template.html, /max-width:560px/);
    for (const pattern of ENGLISH_DEFAULTS) {
      assert.doesNotMatch(template.subject, pattern, `${id} subject still English`);
      assert.doesNotMatch(template.html, pattern, `${id} body still English`);
    }
  }

  assert.match(AUTH_EMAIL_TEMPLATES.confirmation.html, /\{\{ \.ConfirmationURL \}\}/);
  assert.match(AUTH_EMAIL_TEMPLATES.recovery.html, /\{\{ \.ConfirmationURL \}\}/);
  assert.match(AUTH_EMAIL_TEMPLATES.emailChange.html, /\{\{ \.ConfirmationURL \}\}/);
  assert.match(AUTH_EMAIL_TEMPLATES.emailChange.html, /\{\{ \.NewEmail \}\}/);
  assert.match(AUTH_EMAIL_TEMPLATES.magicLink.html, /\{\{ \.ConfirmationURL \}\}/);
  assert.match(AUTH_EMAIL_TEMPLATES.magicLink.html, /\{\{ \.Token \}\}/);
  assert.match(AUTH_EMAIL_TEMPLATES.reauthentication.html, /\{\{ \.Token \}\}/);
  assert.match(AUTH_EMAIL_TEMPLATES.passwordChanged.subject, /mot de passe/i);
});

test("rendered Auth links stay functional without sending mail", () => {
  const confirmationUrl = "https://example.test/auth/recuperation?token=demo";
  const rendered = AUTH_EMAIL_TEMPLATES.confirmation.html.replaceAll(
    "{{ .ConfirmationURL }}",
    confirmationUrl,
  );
  assert.match(rendered, /https:\/\/example\.test\/auth\/recuperation\?token=demo/);
  assert.doesNotMatch(rendered, /\{\{ \.ConfirmationURL \}\}/);
});
