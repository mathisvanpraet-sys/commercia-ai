import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("calendar assist returns a local demo payload before any provider call", async () => {
  const src = await readFile(new URL("../../app/api/calendrier/assist/route.ts", import.meta.url), "utf8");
  const demoIdx = src.indexOf("if (demo)");
  const chatIdx = src.indexOf("await callChat");
  assert.ok(demoIdx > 0);
  assert.ok(chatIdx > demoIdx);
  assert.match(src, /account\.mode === "demo"/);
  assert.match(src, /debitedText: false/);
});

test("PLV assist returns a local demo payload before any provider call", async () => {
  const src = await readFile(new URL("../../app/api/media/plv/assist/route.ts", import.meta.url), "utf8");
  assert.match(src, /account\.mode === "demo"/);
  const demoImprove = src.indexOf("if (demo)");
  const chatIdx = src.indexOf("await callChat");
  assert.ok(demoImprove > 0);
  assert.ok(chatIdx > demoImprove);
});

test("text generate route uses the OpenAI gateway", async () => {
  const src = await readFile(new URL("../../app/api/generate/route.ts", import.meta.url), "utf8");
  assert.match(src, /openaiFetch/);
  assert.match(src, /isPreviewAiSpendLocked/);
  assert.equal(src.includes("api.openai.com"), false);
});

test("Preview fetch lock and instrumentation stay server-side", async () => {
  const lock = await readFile(new URL("./preview-fetch-lock.ts", import.meta.url), "utf8");
  const instrumentation = await readFile(new URL("../../instrumentation.ts", import.meta.url), "utf8");
  const probe = await readFile(new URL("../../app/api/ops/preview-ai-lock/route.ts", import.meta.url), "utf8");
  assert.match(lock, /api\.openai\.com/);
  assert.match(instrumentation, /installPreviewOpenAiFetchLock/);
  assert.match(probe, /previewAiSpendLocked/);
  assert.equal(probe.includes("OPENAI_API_KEY"), false);
});
