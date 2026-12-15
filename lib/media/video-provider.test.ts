import assert from "node:assert/strict";
import test from "node:test";
import { createMockVideoProvider, resetMockVideoJobs } from "./video-mock-provider.ts";
import {
  getConfiguredVideoProviderId,
  isVideoLiveEnabled,
  isVideoProviderReady,
  parseVideoFormat,
} from "./video-provider.ts";
import { buildVideoPrompt } from "./video-resolve.ts";

test("parseVideoFormat accepts UI labels", () => {
  assert.equal(parseVideoFormat("Vertical 9:16"), "9:16");
  assert.equal(parseVideoFormat("1:1"), "1:1");
  assert.equal(parseVideoFormat("Horizontal 16:9"), "16:9");
  assert.equal(parseVideoFormat("nope"), null);
});

test("buildVideoPrompt stays bounded", () => {
  const prompt = buildVideoPrompt({
    description: "Promo week-end",
    sector: "Boulangerie",
    produit: "Baguette",
  });
  assert.match(prompt, /Boulangerie/);
  assert.ok(prompt.length <= 2000);
});

test("mock provider completes without live billing", async () => {
  resetMockVideoJobs();
  const prev = process.env.VERCEL_ENV;
  process.env.VERCEL_ENV = "preview";
  try {
    const provider = createMockVideoProvider();
    const job = await provider.createJob({
      prompt: "Vidéo test commerce local",
      format: "9:16",
    });
    assert.equal(job.liveBilled, false);
    assert.equal(job.provider, "mock");
    // Allow microtasks to finish
    await new Promise((r) => setTimeout(r, 10));
    const polled = await provider.getJob(job.id);
    assert.ok(polled);
    assert.ok(polled && (polled.status === "completed" || polled.status === "processing" || polled.status === "queued"));
  } finally {
    if (prev === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = prev;
    resetMockVideoJobs();
  }
});

test("live flag defaults off", () => {
  const prev = process.env.VIDEO_LIVE_ENABLED;
  delete process.env.VIDEO_LIVE_ENABLED;
  assert.equal(isVideoLiveEnabled(), false);
  if (prev !== undefined) process.env.VIDEO_LIVE_ENABLED = prev;
});

test("mock cancel prevents completion debit path", async () => {
  resetMockVideoJobs();
  const prev = process.env.VERCEL_ENV;
  process.env.VERCEL_ENV = "preview";
  try {
    const provider = createMockVideoProvider();
    const job = await provider.createJob({ prompt: "Annulation mock test", format: "9:16" });
    assert.equal(await provider.cancelJob?.(job.id), true);
    const polled = await provider.getJob(job.id);
    assert.equal(polled?.status, "cancelled");
    assert.equal(polled?.liveBilled, false);
    assert.equal(polled?.videoPath, null);
  } finally {
    if (prev === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = prev;
    resetMockVideoJobs();
  }
});

test("mock completed jobs are marked mock and use mock:// path", async () => {
  resetMockVideoJobs();
  const prev = process.env.VERCEL_ENV;
  process.env.VERCEL_ENV = "preview";
  try {
    const provider = createMockVideoProvider();
    const job = await provider.createJob({ prompt: "Promo boulangerie test", format: "1:1" });
    await new Promise((r) => setTimeout(r, 20));
    const polled = await provider.getJob(job.id);
    assert.ok(polled);
    assert.equal(polled?.provider, "mock");
    assert.equal(polled?.liveBilled, false);
    if (polled?.status === "completed") {
      assert.ok(polled.videoPath?.startsWith("mock://"));
    }
  } finally {
    if (prev === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = prev;
    resetMockVideoJobs();
  }
});

test("provider readiness respects VIDEO_PROVIDER", () => {
  const prevP = process.env.VIDEO_PROVIDER;
  const prevE = process.env.VERCEL_ENV;
  process.env.VIDEO_PROVIDER = "mock";
  process.env.VERCEL_ENV = "preview";
  assert.equal(getConfiguredVideoProviderId(), "mock");
  assert.equal(isVideoProviderReady(), true);
  process.env.VERCEL_ENV = "production";
  assert.equal(isVideoProviderReady(), false);
  if (prevP === undefined) delete process.env.VIDEO_PROVIDER;
  else process.env.VIDEO_PROVIDER = prevP;
  if (prevE === undefined) delete process.env.VERCEL_ENV;
  else process.env.VERCEL_ENV = prevE;
});
