import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("auth mailer client forces implicit flow (not @supabase/ssr PKCE)", async () => {
  const src = await readFile(new URL("./auth-mailer.ts", import.meta.url), "utf8");
  assert.match(src, /flowType:\s*"implicit"/);
  assert.match(src, /createClient/);
  assert.match(src, /isPkceEmailVerifyToken/);
  assert.match(src, /token\.startsWith\("pkce_"\)/);
  assert.doesNotMatch(src, /createServerClient|createBrowserClient|createSupabaseServerClient/);
});

test("register and verification use implicit mailer client (Gmail-safe signup links)", async () => {
  const register = await readFile(
    new URL("../../app/api/auth/register/route.ts", import.meta.url),
    "utf8",
  );
  const verification = await readFile(
    new URL("../../app/api/auth/verification/route.ts", import.meta.url),
    "utf8",
  );
  assert.match(register, /createAuthMailerClient/);
  assert.match(register, /mailer\.auth\.signUp/);
  assert.doesNotMatch(register, /route\.supabase\.auth\.signUp/);
  assert.match(verification, /createAuthMailerClient/);
  assert.match(verification, /mailer\.auth\.resend/);
  assert.doesNotMatch(verification, /route\.supabase\.auth\.resend/);
});

test("forgot route uses auth mailer implicit client and blocks sends by default", async () => {
  const forgot = await readFile(
    new URL("../../app/api/auth/forgot/route.ts", import.meta.url),
    "utf8",
  );
  assert.match(forgot, /createAuthMailerClient/);
  assert.match(forgot, /supabase_auth_smtp_implicit/);
  assert.match(forgot, /recoverySendsEnabled/);
  assert.match(forgot, /recovery_send_blocked/);
  assert.match(forgot, /from "@\/lib\/auth\/recovery-sends"/);
  assert.doesNotMatch(
    forgot,
    /Définissez AUTH_RECOVERY_SENDS_ENABLED=1 uniquement après validation/,
  );
  assert.match(
    forgot,
    /La réinitialisation du mot de passe est temporairement indisponible/,
  );
  assert.doesNotMatch(forgot, /createSupabaseServerClient/);
});
