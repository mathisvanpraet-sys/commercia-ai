import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { EXPECTED_PREVIEW_DEPLOY_HOST } from "../ops/preview-deploy-url.ts";
import { authRecoveryRedirectTo, authSignupRedirectTo } from "./redirects.ts";

const SITE = `https://${EXPECTED_PREVIEW_DEPLOY_HOST}`;

test("Preview Site URL recommendation never uses Production marketing host", () => {
  const src = readFileSync(new URL("../../scripts/preview-auth-url-settings.mjs", import.meta.url), "utf8");
  assert.match(src, /commercia-ai-git-stripe-test-mathisvanpraet-6611\.vercel\.app/);
  assert.match(src, /auth\/recuperation/);
  assert.match(src, /neverAddOnPreview/);
  assert.match(src, /commercia-ai\.com/);
  assert.doesNotMatch(src, /siteUrl:\s*"https:\/\/commercia-ai\.com"/);
});

test("app signup/recovery redirects stay on Preview alias when origin is Preview", () => {
  assert.equal(authSignupRedirectTo(SITE), `${SITE}/auth/recuperation?type=signup`);
  assert.equal(authRecoveryRedirectTo(SITE), `${SITE}/auth/recuperation`);
  assert.doesNotMatch(authSignupRedirectTo(SITE), /commercia-ai\.com/);
  assert.doesNotMatch(authRecoveryRedirectTo(SITE), /commercia-ai\.com/);
});
