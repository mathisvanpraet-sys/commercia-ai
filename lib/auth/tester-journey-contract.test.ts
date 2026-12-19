import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { shouldConsumeGenerationQuota } from "../billing/demo-quota.ts";
import { assertToolCallable, IMAGE_QUOTAS, TEXT_QUOTAS } from "../billing/plan-access.ts";

test("Free tester quotas: 5 texts, 0 images; demo skips text debit", () => {
  const prevEnv = process.env.VERCEL_ENV;
  const prevUrl = process.env.SUPABASE_URL;
  const prevPublic = process.env.NEXT_PUBLIC_SUPABASE_URL;
  process.env.VERCEL_ENV = "production";
  process.env.SUPABASE_URL = "https://syptbvgoahwbhxqotmdr.supabase.co";
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  try {
    assert.equal(TEXT_QUOTAS.free, 5);
    assert.equal(IMAGE_QUOTAS.free, 0);
    assert.equal(shouldConsumeGenerationQuota({ demo: true, admin: false }), false);
    assert.equal(shouldConsumeGenerationQuota({ demo: false, admin: false }), true);
  } finally {
    if (prevEnv === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = prevEnv;
    if (prevUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = prevUrl;
    if (prevPublic === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = prevPublic;
  }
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
  assert.match(src, /Preview · simulations, aucun crédit débité/);
  assert.match(src, /Indispo/);
  assert.match(src, /Vidéos indisponibles/);
  const nav = await readFile(new URL("../../lib/navigation.ts", import.meta.url), "utf8");
  assert.match(nav, /videos/);
  assert.match(nav, /shopify/);
});

test("testers pack documents parcours and email limits", async () => {
  const readme = await readFile(new URL("../../docs/testers/README.md", import.meta.url), "utf8");
  assert.match(readme, /parcours-testeurs\.md/);
  assert.match(readme, /guide-accueil\.md/);
  assert.match(readme, /email-resend-status\.md/);
  assert.match(readme, /Shopify/);
});

test("videos and shopify merchant screens stay unavailable without fake forms", async () => {
  const videos = await readFile(new URL("../../components/video/video-workspace.tsx", import.meta.url), "utf8");
  const shopify = await readFile(new URL("../../components/shopify/shopify-workspace.tsx", import.meta.url), "utf8");
  const catalog = await readFile(new URL("../../lib/catalog.ts", import.meta.url), "utf8");
  assert.match(videos, /La génération vidéo n&apos;est pas ouverte/);
  assert.doesNotMatch(videos, /Lancer la génération/);
  assert.doesNotMatch(videos, /VIDEO_PROVIDER/);
  assert.match(shopify, /La connexion Shopify n&apos;est pas ouverte/);
  assert.doesNotMatch(shopify, /Connecter via OAuth/);
  assert.match(catalog, /Connexion boutique indisponible/);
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
