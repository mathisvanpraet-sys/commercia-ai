import assert from "node:assert/strict";
import test from "node:test";
import { appOrigin } from "./site.ts";
import { authRecoveryRedirectTo, authSignupRedirectTo, AUTH_CALLBACK_PATH } from "./auth/redirects.ts";

test("Preview ignores Production NEXT_PUBLIC_SITE_URL and uses request origin", () => {
  const request = new Request(
    "https://commercia-ai-git-stripe-test-mathisvanpraet-6611.vercel.app/api/auth/register",
  );
  const origin = appOrigin(request, {
    VERCEL_ENV: "preview",
    NEXT_PUBLIC_SITE_URL: "https://commercia-ai.com",
    VERCEL_URL: "commercia-ai-git-stripe-test-mathisvanpraet-6611.vercel.app",
  });
  assert.equal(origin, "https://commercia-ai-git-stripe-test-mathisvanpraet-6611.vercel.app");
});

test("Preview falls back to VERCEL_URL when request origin is marketing prod", () => {
  // Unusual but defensive: if somehow request looks like prod while ENV is preview.
  const request = new Request("https://commercia-ai.com/api/auth/register");
  const origin = appOrigin(request, {
    VERCEL_ENV: "preview",
    NEXT_PUBLIC_SITE_URL: "https://commercia-ai.com",
    VERCEL_URL: "commercia-hgon2c0xj-mathisvanpraet-6611.vercel.app",
  });
  assert.equal(origin, "https://commercia-hgon2c0xj-mathisvanpraet-6611.vercel.app");
});

test("Production uses NEXT_PUBLIC_SITE_URL when valid", () => {
  const request = new Request("https://ignored.example/api/auth/login");
  const origin = appOrigin(request, {
    VERCEL_ENV: "production",
    NEXT_PUBLIC_SITE_URL: "https://commercia-ai.com",
  });
  assert.equal(origin, "https://commercia-ai.com");
});

test("Production falls back to request origin when SITE_URL unset", () => {
  const request = new Request("https://commercia-ai.com/api/auth/forgot");
  const origin = appOrigin(request, {
    VERCEL_ENV: "production",
    NEXT_PUBLIC_SITE_URL: "",
  });
  assert.equal(origin, "https://commercia-ai.com");
  assert.equal(authRecoveryRedirectTo(origin), "https://commercia-ai.com/auth/recuperation");
});

test("signup and recovery redirects share /auth/recuperation", () => {
  assert.equal(AUTH_CALLBACK_PATH, "/auth/recuperation");
  assert.equal(
    authSignupRedirectTo("https://preview.example"),
    "https://preview.example/auth/recuperation?type=signup",
  );
  assert.equal(
    authRecoveryRedirectTo("https://preview.example"),
    "https://preview.example/auth/recuperation",
  );
});
