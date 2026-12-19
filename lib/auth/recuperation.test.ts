import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  hasHashAuthCredential,
  hasHashAuthError,
  hasQueryAuthCredential,
  parseRecuperationHash,
  parseRecuperationSearch,
  recuperationApiCompletionPath,
  recuperationDestinationPath,
  resolveOtpType,
} from "./recuperation.ts";

test("parses PKCE code query format", () => {
  const parsed = parseRecuperationSearch("?code=abc123&type=recovery");
  assert.equal(parsed.code, "abc123");
  assert.equal(parsed.tokenHash, null);
  assert.equal(parsed.type, "recovery");
  assert.equal(hasQueryAuthCredential(parsed), true);
  assert.match(
    recuperationApiCompletionPath(parsed),
    /\/api\/auth\/recuperation\?code=abc123&type=recovery/,
  );
});

test("parses token_hash recovery query format", () => {
  const parsed = parseRecuperationSearch(
    new URLSearchParams({ token_hash: "th_test", type: "recovery" }),
  );
  assert.equal(parsed.code, null);
  assert.equal(parsed.tokenHash, "th_test");
  assert.equal(resolveOtpType(parsed.type), "recovery");
  assert.equal(hasQueryAuthCredential(parsed), true);
  assert.equal(recuperationDestinationPath({ type: "recovery", ok: true }), "/reinitialiser");
  assert.equal(
    recuperationDestinationPath({ type: "recovery", ok: false }),
    "/reinitialiser?erreur=lien",
  );
});

test("parses implicit hash access_token recovery format without logging secrets", () => {
  const parsed = parseRecuperationHash(
    "#access_token=tok_access&refresh_token=tok_refresh&type=recovery&expires_in=3600",
  );
  assert.equal(parsed.type, "recovery");
  assert.equal(hasHashAuthCredential(parsed), true);
  assert.equal(hasHashAuthError(parsed), false);
  assert.equal(parsed.accessToken?.startsWith("tok_"), true);
  assert.equal(parsed.refreshToken?.startsWith("tok_"), true);
  assert.equal(recuperationDestinationPath({ type: parsed.type, ok: true }), "/reinitialiser");
});

test("hash auth errors map to failed destination", () => {
  const parsed = parseRecuperationHash(
    "#error=access_denied&error_code=otp_expired&error_description=expired",
  );
  assert.equal(hasHashAuthError(parsed), true);
  assert.equal(hasHashAuthCredential(parsed), false);
  assert.equal(
    recuperationDestinationPath({ type: null, ok: false }),
    "/reinitialiser?erreur=lien",
  );
});

test("signup query destinations use /connexion", () => {
  assert.equal(
    recuperationDestinationPath({ type: "signup", ok: true }),
    "/connexion?confirme=1",
  );
  assert.equal(
    recuperationDestinationPath({ type: "email", ok: false }),
    "/connexion?erreur=lien",
  );
});

test("API recuperation route uses route client cookies and both query exchanges", async () => {
  const src = await readFile(
    new URL("../../app/api/auth/recuperation/route.ts", import.meta.url),
    "utf8",
  );
  assert.match(src, /createSupabaseRouteClient/);
  assert.match(src, /applyCookies/);
  assert.match(src, /exchangeCodeForSession/);
  assert.match(src, /verifyOtp/);
  assert.match(src, /getUser/);
  assert.doesNotMatch(src, /access_token/);
  assert.doesNotMatch(src, /console\.log/);
});

test("browser recuperation page handles hash session and forwards query to API", async () => {
  const src = await readFile(
    new URL("../../app/auth/recuperation/page.tsx", import.meta.url),
    "utf8",
  );
  assert.match(src, /search\.type \?\? hash\.type/);
  assert.match(src, /createSupabaseBrowserClient/);
  assert.match(src, /setSession/);
  assert.match(src, /recuperationApiCompletionPath/);
  assert.match(src, /hasHashAuthCredential/);
  assert.match(src, /hasQueryAuthCredential/);
  assert.doesNotMatch(src, /console\.log/);
});

test("legacy server-only recuperation route.ts is removed", async () => {
  let missing = false;
  try {
    await readFile(new URL("../../app/auth/recuperation/route.ts", import.meta.url), "utf8");
  } catch {
    missing = true;
  }
  assert.equal(missing, true);
});

test("reset still requires authenticated session for password update", async () => {
  const reset = await readFile(
    new URL("../../app/api/auth/reset/route.ts", import.meta.url),
    "utf8",
  );
  assert.match(reset, /getUser/);
  assert.match(reset, /updateUser\(\{\s*password/);
});
