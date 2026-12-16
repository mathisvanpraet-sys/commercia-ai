import assert from "node:assert/strict";
import test from "node:test";
import { recoverySendsEnabled } from "./recovery-sends.ts";

test("Production stays gated until AUTH_RECOVERY_SENDS_ENABLED is set", () => {
  assert.equal(recoverySendsEnabled({ VERCEL_ENV: "production" }), false);
  assert.equal(
    recoverySendsEnabled({ VERCEL_ENV: "production", AUTH_RECOVERY_SENDS_ENABLED: "0" }),
    false,
  );
  assert.equal(
    recoverySendsEnabled({ VERCEL_ENV: "production", AUTH_RECOVERY_SENDS_ENABLED: "1" }),
    true,
  );
});

test("Preview blocks recovery sends without explicit flag", () => {
  assert.equal(recoverySendsEnabled({ VERCEL_ENV: "preview" }), false);
  assert.equal(recoverySendsEnabled({ VERCEL_ENV: "preview", AUTH_RECOVERY_SENDS_ENABLED: "" }), false);
  assert.equal(recoverySendsEnabled({ VERCEL_ENV: "preview", AUTH_RECOVERY_SENDS_ENABLED: "0" }), false);
});

test("Preview enables recovery when flag is 1 or true", () => {
  assert.equal(recoverySendsEnabled({ VERCEL_ENV: "preview", AUTH_RECOVERY_SENDS_ENABLED: "1" }), true);
  assert.equal(recoverySendsEnabled({ VERCEL_ENV: "preview", AUTH_RECOVERY_SENDS_ENABLED: "true" }), true);
  assert.equal(recoverySendsEnabled({ VERCEL_ENV: "preview", AUTH_RECOVERY_SENDS_ENABLED: "TRUE" }), true);
});

test("Local / unset VERCEL_ENV stays gated like Preview", () => {
  assert.equal(recoverySendsEnabled({}), false);
  assert.equal(recoverySendsEnabled({ VERCEL_ENV: "development" }), false);
  assert.equal(recoverySendsEnabled({ VERCEL_ENV: "development", AUTH_RECOVERY_SENDS_ENABLED: "1" }), true);
});
