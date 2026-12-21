import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  extractPublicPreviewEnv,
  isolatedPreviewDiagnostic,
  isolatedPreviewProcessEnv,
} from "./preview-public-local.ts";

const previewUrl = "https://livffvwtlwlyrfqetbwz.supabase.co";
const prodUrl = "https://syptbvgoahwbhxqotmdr.supabase.co";
const anon = "sb_publishable_test_public_anon_key_value";

test("extracts only public Preview vars and refuses Production", () => {
  const ok = extractPublicPreviewEnv(
    `NEXT_PUBLIC_SUPABASE_URL=${previewUrl}\nNEXT_PUBLIC_SUPABASE_ANON_KEY=${anon}\nSUPABASE_SERVICE_ROLE_KEY=should-not-be-copied\n`,
  );
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.host, "livffvwtlwlyrfqetbwz.supabase.co");
    assert.equal(ok.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, anon);
  }
  const refused = extractPublicPreviewEnv(
    `NEXT_PUBLIC_SUPABASE_URL=${prodUrl}\nNEXT_PUBLIC_SUPABASE_ANON_KEY=${anon}\n`,
  );
  assert.equal(refused.ok, false);
  if (!refused.ok) assert.equal(refused.reason, "refusing_production_host");
});

test("isolated process env blanks Production-capable secrets", () => {
  const env = isolatedPreviewProcessEnv(
    { NEXT_PUBLIC_SUPABASE_URL: previewUrl, NEXT_PUBLIC_SUPABASE_ANON_KEY: anon },
    "http://127.0.0.1:3025",
  );
  assert.equal(env.SUPABASE_SERVICE_ROLE_KEY, "");
  assert.equal(env.OPENAI_API_KEY, "");
  assert.equal(env.STRIPE_SECRET_KEY, "");
  assert.equal(env.ADMIN_USER_IDS, "");
  assert.equal(env.AI_TEST_MODE, "strict");
  assert.equal(env.SUPABASE_URL, previewUrl);
  assert.equal(env.ORG_ACTIVE_BILLING_RPC, "");
});

test("isolated Preview build restores tsconfig after Next distDir rewrite", () => {
  const src = readFileSync(new URL("../../scripts/build-preview-public-local.mjs", import.meta.url), "utf8");
  assert.match(src, /tsconfigBefore/);
  assert.match(src, /tsconfigRestored/);
  assert.match(src, /writeFileSync\("tsconfig.json", tsconfigBefore\)/);
});

test("diagnostic never needs secret values", () => {
  const diagnostic = isolatedPreviewDiagnostic({
    host: "livffvwtlwlyrfqetbwz.supabase.co",
    hasAnon: true,
    hasServiceRole: false,
    hasOpenAi: false,
  });
  assert.equal(diagnostic.previewHost, true);
  assert.equal(diagnostic.productionHost, false);
  assert.equal(JSON.stringify(diagnostic).includes(anon), false);
});
