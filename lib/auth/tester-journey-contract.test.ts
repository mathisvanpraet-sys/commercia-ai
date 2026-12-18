import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { shouldConsumeGenerationQuota } from "../billing/demo-quota.ts";
import { assertToolCallable, IMAGE_QUOTAS, TEXT_QUOTAS } from "../billing/plan-access.ts";

test("Free tester quotas: 5 texts, 0 images; demo skips text debit", () => {
  assert.equal(TEXT_QUOTAS.free, 5);
  assert.equal(IMAGE_QUOTAS.free, 0);
  assert.equal(shouldConsumeGenerationQuota({ demo: true, admin: false }), false);
  assert.equal(shouldConsumeGenerationQuota({ demo: false, admin: false }), true);
});

test("videos and shopify stay non-operational for testers", () => {
  const videos = assertToolCallable("business", "videos");
  const shopify = assertToolCallable("business", "shopify");
  assert.equal(videos.ok, false);
  assert.equal(shopify.ok, false);
  if (!videos.ok) assert.equal(videos.reason, "not_operational");
  if (!shopify.ok) assert.equal(shopify.reason, "not_operational");
});

test("app shell surfaces demo badge and Indispo for videos/shopify", async () => {
  const src = await readFile(new URL("../../components/app-shell.tsx", import.meta.url), "utf8");
  assert.match(src, /Mode démo · textes sans crédit/);
  assert.match(src, /Indispo/);
  assert.match(src, /videos/);
  assert.match(src, /shopify/);
});

test("testers pack documents parcours and email limits", async () => {
  const readme = await readFile(new URL("../../docs/testers/README.md", import.meta.url), "utf8");
  assert.match(readme, /parcours-testeurs\.md/);
  assert.match(readme, /email-resend-status\.md/);
  assert.match(readme, /Shopify/);
});

test("first-tester onboarding and feedback surfaces exist", async () => {
  const dashboard = await readFile(new URL("../../app/dashboard/page.tsx", import.meta.url), "utf8");
  const outils = await readFile(new URL("../../app/outils/page.tsx", import.meta.url), "utf8");
  const retours = await readFile(new URL("../../app/retours/page.tsx", import.meta.url), "utf8");
  const nav = await readFile(new URL("../../lib/navigation.ts", import.meta.url), "utf8");
  assert.match(dashboard, /Première création/);
  assert.match(dashboard, /\/outils\/instagram/);
  assert.match(outils, /redirect\("\/dashboard"\)/);
  assert.match(retours, /\/api\/feedback/);
  assert.match(nav, /\/retours/);
});
