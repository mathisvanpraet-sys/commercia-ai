import assert from "node:assert/strict";
import test from "node:test";
import { shouldConsumeGenerationQuota, shouldConsumeImageQuota } from "./demo-quota.ts";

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

const productionEnv = {
  VERCEL_ENV: "production",
  SUPABASE_URL: "https://syptbvgoahwbhxqotmdr.supabase.co",
  NEXT_PUBLIC_SUPABASE_URL: undefined,
};

test("demo placeholders do not consume client quota", () => {
  withEnv(productionEnv, () => {
    assert.equal(shouldConsumeGenerationQuota({ demo: true }), false);
    assert.equal(shouldConsumeGenerationQuota({ demo: true, admin: false }), false);
  });
});

test("live generations consume quota", () => {
  withEnv(productionEnv, () => {
    assert.equal(shouldConsumeGenerationQuota({ demo: false }), true);
  });
});

test("admin test mode always consumes admin test quota", () => {
  withEnv(productionEnv, () => {
    assert.equal(shouldConsumeGenerationQuota({ demo: true, admin: true }), true);
    assert.equal(shouldConsumeGenerationQuota({ demo: false, admin: true }), true);
  });
});

test("free demo journey never bills text quota when demo flag is set", () => {
  withEnv(productionEnv, () => {
    // Regression: Preview stripe-test used to call record_generation for demo.
    assert.equal(shouldConsumeGenerationQuota({ demo: true, admin: false }), false);
  });
});

test("Preview never consumes generation quota, including admin live mode", () => {
  withEnv(
    {
      VERCEL_ENV: "preview",
      SUPABASE_URL: undefined,
      NEXT_PUBLIC_SUPABASE_URL: undefined,
    },
    () => {
      assert.equal(shouldConsumeGenerationQuota({ demo: false }), false);
      assert.equal(shouldConsumeGenerationQuota({ demo: true, admin: true }), false);
      assert.equal(shouldConsumeImageQuota(), false);
    },
  );
});

test("Production still consumes image quota", () => {
  withEnv(productionEnv, () => {
    assert.equal(shouldConsumeImageQuota(), true);
  });
});
