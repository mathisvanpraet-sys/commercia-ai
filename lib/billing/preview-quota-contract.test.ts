import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

async function read(rel: string) {
  return readFile(new URL(`../../${rel}`, import.meta.url), "utf8");
}

test("text generate skips quota debit on Preview via shouldConsumeGenerationQuota", async () => {
  const src = await read("app/api/generate/route.ts");
  assert.match(src, /shouldConsumeGenerationQuota/);
  assert.match(src, /if \(!consumeQuota\) \{[\s\S]*saveDemoCreationSupabase/);
});

test("avis skips quota debit on Preview via shouldConsumeGenerationQuota", async () => {
  const src = await read("app/api/avis/route.ts");
  assert.match(src, /shouldConsumeGenerationQuota/);
  assert.match(src, /if \(!consumeQuota\) \{[\s\S]*saveDemoCreationSupabase/);
  const consumeIdx = src.indexOf("const consumeQuota = shouldConsumeGenerationQuota");
  const rpcIdx = src.indexOf('admin ? "record_admin_generation" : "record_generation"');
  assert.ok(consumeIdx > 0 && rpcIdx > consumeIdx);
});

test("calendar skips quota debit on Preview via shouldConsumeGenerationQuota", async () => {
  const src = await read("app/api/calendrier/route.ts");
  assert.match(src, /shouldConsumeGenerationQuota/);
  assert.match(src, /if \(!consumeQuota\) \{[\s\S]*saveDemoCreationSupabase/);
  const consumeIdx = src.indexOf("const consumeQuota = shouldConsumeGenerationQuota");
  const rpcIdx = src.indexOf('admin ? "record_admin_generation" : "record_generation"');
  assert.ok(consumeIdx > 0 && rpcIdx > consumeIdx);
});

test("image Preview path saves without record_image_creation debit", async () => {
  const src = await read("app/api/media/image/route.ts");
  assert.match(src, /shouldConsumeImageQuota/);
  assert.match(src, /if \(!consumeImageQuota\) \{[\s\S]*saveDemoCreationSupabase/);
  assert.match(src, /callRecordRpc\([\s\S]*"record_image_creation"/);
  const previewIdx = src.indexOf("if (!consumeImageQuota)");
  const rpcIdx = src.indexOf('"record_image_creation"');
  assert.ok(previewIdx > 0 && rpcIdx > previewIdx);
});

test("PLV save Preview path does not debit image quota", async () => {
  const src = await read("app/api/media/plv/route.ts");
  assert.match(src, /shouldConsumeImageQuota/);
  assert.match(src, /if \(!shouldConsumeImageQuota\(\)\) \{[\s\S]*saveDemoCreationSupabase/);
  assert.match(src, /debited: false as const/);
  assert.match(src, /callRecordRpc\([\s\S]*"record_image_creation"/);
});

test("commercial image quotas stay unchanged", async () => {
  const src = await read("lib/billing/plan-access.ts");
  assert.match(src, /free: 0/);
  assert.match(src, /premium: 20/);
  assert.match(src, /pro: 50/);
  assert.match(src, /business: 150/);
});
