import assert from "node:assert/strict";
import test from "node:test";
import {
  isAiStrictTestMode,
  isPreviewAiSpendLocked,
  liveAiBlockedReason,
  mustSimulateAiProvider,
} from "./runtime.ts";

function withEnv(vars: Record<string, string | undefined>, fn: () => void) {
  const previous: Record<string, string | undefined> = {};
  for (const key of Object.keys(vars)) previous[key] = process.env[key];
  try {
    for (const [key, value] of Object.entries(vars)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    fn();
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test("AI_TEST_MODE=off disables automatic test detection", () => {
  withEnv({ AI_TEST_MODE: "off", VERCEL_ENV: "production", SUPABASE_URL: undefined, NEXT_PUBLIC_SUPABASE_URL: undefined }, () => {
    assert.equal(isAiStrictTestMode(), false);
    assert.equal(isPreviewAiSpendLocked(), false);
    assert.equal(liveAiBlockedReason(), null);
  });
});

test("AI_TEST_MODE=strict forces simulated provider mode", () => {
  withEnv({ AI_TEST_MODE: "strict", VERCEL_ENV: "production", SUPABASE_URL: undefined, NEXT_PUBLIC_SUPABASE_URL: undefined }, () => {
    assert.equal(isAiStrictTestMode(), true);
    assert.match(liveAiBlockedReason() ?? "", /test strict/i);
  });
});

test("VERCEL_ENV=preview locks live AI even if AI_TEST_MODE=off", () => {
  withEnv(
    {
      AI_TEST_MODE: "off",
      VERCEL_ENV: "preview",
      SUPABASE_URL: undefined,
      NEXT_PUBLIC_SUPABASE_URL: undefined,
    },
    () => {
      assert.equal(isPreviewAiSpendLocked(), true);
      assert.equal(mustSimulateAiProvider(), true);
      assert.match(liveAiBlockedReason() ?? "", /Preview/);
    },
  );
});

test("Preview Supabase host locks live AI without a client flag", () => {
  withEnv(
    {
      AI_TEST_MODE: "off",
      VERCEL_ENV: "production",
      SUPABASE_URL: "https://livffvwtlwlyrfqetbwz.supabase.co",
      NEXT_PUBLIC_SUPABASE_URL: undefined,
    },
    () => {
      assert.equal(isPreviewAiSpendLocked(), true);
      assert.equal(mustSimulateAiProvider(), true);
    },
  );
});

test("Production host does not lock live AI", () => {
  withEnv(
    {
      AI_TEST_MODE: "off",
      VERCEL_ENV: "production",
      SUPABASE_URL: "https://syptbvgoahwbhxqotmdr.supabase.co",
      NEXT_PUBLIC_SUPABASE_URL: undefined,
    },
    () => {
      assert.equal(isPreviewAiSpendLocked(), false);
      assert.equal(mustSimulateAiProvider(), false);
    },
  );
});
