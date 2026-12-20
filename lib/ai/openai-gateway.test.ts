import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { openaiFetch, openaiProviderUrl } from "./openai-gateway.ts";
import { isAiStrictTestMode } from "./runtime.ts";
import { simulatedPngBytes } from "./simulate.ts";
import { generateOpenAIImage } from "../media/openai-image.ts";
import { parseAvisGenerateResponse } from "../avis/parse.ts";
import { parseCalendarAiResponse } from "../calendar/parse.ts";
import { buildAvisGeneratePrompt } from "../avis/prompt.ts";
import { buildCalendarPrompt } from "../calendar/prompt.ts";
import { createOpenAIVideoProvider } from "../media/video-openai-provider.ts";
import type { CalendarBrief } from "../calendar/types.ts";

const SKIP_DIRS = new Set(["node_modules", ".next", ".next-preview-final", ".git", "coverage", "tmp"]);

async function walk(dir: string, files: string[] = []): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      await walk(full, files);
      continue;
    }
    if (/\.(ts|tsx|js|mjs)$/.test(entry.name)) files.push(full);
  }
  return files;
}

function withEnv(vars: Record<string, string | undefined>, fn: () => Promise<void> | void) {
  const previous: Record<string, string | undefined> = {};
  for (const key of Object.keys(vars)) previous[key] = process.env[key];
  const restore = () => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  };
  try {
    for (const [key, value] of Object.entries(vars)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    const result = fn();
    if (result && typeof (result as Promise<void>).then === "function") {
      return (result as Promise<void>).finally(restore);
    }
    restore();
    return result;
  } catch (error) {
    restore();
    throw error;
  }
}

test("strict test mode is on during unit tests", () => {
  assert.equal(isAiStrictTestMode(), true);
});

test("gateway refuses non-OpenAI URLs", () => {
  assert.throws(() => openaiProviderUrl("https://example.com/v1/responses"));
});

test("strict gateway never performs a live fetch", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = (async () => {
    throw new Error("live fetch forbidden");
  }) as typeof fetch;
  try {
    const response = await openaiFetch("/v1/responses", {
      method: "POST",
      body: JSON.stringify({ input: "promotion boulangerie" }),
    });
    assert.equal(response.ok, true);
    const data = (await response.json()) as { output_text?: string };
    assert.ok(data.output_text && data.output_text.length > 8);
    assert.equal(data.output_text?.startsWith("Démonstration —"), false);
  } finally {
    globalThis.fetch = original;
  }
});

test("Preview lock blocks live fetch even when AI_TEST_MODE=off", async () => {
  await withEnv(
    {
      AI_TEST_MODE: "off",
      VERCEL_ENV: "preview",
      SUPABASE_URL: undefined,
      NEXT_PUBLIC_SUPABASE_URL: undefined,
    },
    async () => {
      const original = globalThis.fetch;
      let liveCalls = 0;
      globalThis.fetch = (async () => {
        liveCalls += 1;
        throw new Error("live fetch forbidden");
      }) as typeof fetch;
      try {
        const text = await openaiFetch("/v1/responses", {
          method: "POST",
          body: JSON.stringify({ input: "assistant commerce" }),
        });
        const image = await openaiFetch("/v1/images/generations", {
          method: "POST",
          body: JSON.stringify({ prompt: "vitrine" }),
        });
        const chat = await openaiFetch("/v1/chat/completions", {
          method: "POST",
          body: JSON.stringify({ messages: [{ role: "user", content: "idées" }] }),
        });
        assert.equal(text.ok, true);
        assert.equal(image.ok, true);
        assert.equal(chat.ok, true);
        assert.equal(liveCalls, 0);
      } finally {
        globalThis.fetch = original;
      }
    },
  );
});

test("Production live path still reaches fetch when test mode is off", async () => {
  await withEnv(
    {
      AI_TEST_MODE: "off",
      VERCEL_ENV: "production",
      SUPABASE_URL: "https://syptbvgoahwbhxqotmdr.supabase.co",
      NEXT_PUBLIC_SUPABASE_URL: undefined,
    },
    async () => {
      const original = globalThis.fetch;
      let liveCalls = 0;
      globalThis.fetch = (async (input: RequestInfo | URL) => {
        liveCalls += 1;
        const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
        assert.equal(url.startsWith("https://api.openai.com/"), true);
        return Response.json({ output_text: "live-mock" });
      }) as typeof fetch;
      try {
        const response = await openaiFetch("/v1/responses", {
          method: "POST",
          body: JSON.stringify({ input: "production path" }),
        });
        const data = (await response.json()) as { output_text?: string };
        assert.equal(liveCalls, 1);
        assert.equal(data.output_text, "live-mock");
      } finally {
        globalThis.fetch = original;
      }
    },
  );
});

test("simulated image bytes are a real PNG above the provider minimum", () => {
  const bytes = simulatedPngBytes();
  assert.ok(bytes.length >= 100);
  assert.equal(bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
});

test("image client returns simulated PNG without a live key or network", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = (async () => {
    throw new Error("live fetch forbidden");
  }) as typeof fetch;
  const prev = process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  try {
    const generated = await generateOpenAIImage({
      prompt: "vitrine boulangerie",
      size: "1024x1024",
    });
    assert.equal(generated.ok, true);
    if (generated.ok) {
      assert.ok(generated.bytes.length >= 100);
      assert.equal(generated.mime, "image/png");
    }
  } finally {
    globalThis.fetch = original;
    if (prev === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = prev;
  }
});

test("simulated avis and calendar payloads parse for the UI", async () => {
  const avisPrompt = buildAvisGeneratePrompt(
    {
      review: "Accueil correct mais attente trop longue.",
      companyName: "Boulangerie Test",
      rating: "3",
      platform: "Google",
      tone: "Professionnel",
      sector: "Boulangerie",
      customerName: "",
      context: "",
    },
    [],
  );
  const avis = await openaiFetch("/v1/responses", {
    method: "POST",
    body: JSON.stringify({ input: avisPrompt }),
  });
  const avisData = (await avis.json()) as { output_text?: string };
  assert.ok(parseAvisGenerateResponse(avisData.output_text ?? ""));

  const brief: CalendarBrief = {
    companyName: "Boulangerie Test",
    sector: "Boulangerie",
    audience: "habitants",
    networks: ["Instagram"],
    goals: "visibilité",
    frequency: "1/jour",
    promotions: "",
    events: "",
    startDate: "2026-12-01",
  };
  const calendar = await openaiFetch("/v1/responses", {
    method: "POST",
    body: JSON.stringify({ input: buildCalendarPrompt(brief) }),
  });
  const calendarData = (await calendar.json()) as { output_text?: string };
  const posts = parseCalendarAiResponse(calendarData.output_text ?? "", brief);
  assert.equal(posts?.length, 30);
});

test("Preview video generation fails closed without a live billed job", async () => {
  await withEnv(
    {
      AI_TEST_MODE: "off",
      VERCEL_ENV: "preview",
      VIDEO_LIVE_ENABLED: "1",
      VIDEO_PROVIDER: "openai",
    },
    async () => {
      const original = globalThis.fetch;
      globalThis.fetch = (async () => {
        throw new Error("live fetch forbidden");
      }) as typeof fetch;
      try {
        const job = await createOpenAIVideoProvider().createJob({
          prompt: "Promo commerce",
          format: "9:16",
        });
        assert.equal(job.status, "failed");
        assert.equal(job.liveBilled, false);
        assert.match(job.error ?? "", /Preview|bloquée|bloqué/i);
      } finally {
        globalThis.fetch = original;
      }
    },
  );
});

test("live OpenAI host appears only in the gateway and tests", async () => {
  const files = await walk(process.cwd());
  const offenders: string[] = [];
  for (const file of files) {
    const rel = file.slice(process.cwd().length + 1).replaceAll("\\", "/");
    if (rel.startsWith("lib/ai/")) continue;
    if (rel.endsWith(".test.ts") || rel.endsWith(".test.mjs")) continue;
    const src = await readFile(file, "utf8");
    if (src.includes("api.openai.com")) offenders.push(rel);
  }
  assert.deepEqual(offenders, []);
});

test("gateway source never logs Authorization or API keys", async () => {
  const src = await readFile(new URL("./openai-gateway.ts", import.meta.url), "utf8");
  assert.equal(/console\.(log|info|debug|error|warn)/.test(src), false);
  assert.equal(src.includes("OPENAI_API_KEY"), false);
});

test("cron expire-graces has no OpenAI call", async () => {
  const src = await readFile(new URL("../../app/api/billing/expire-graces/route.ts", import.meta.url), "utf8");
  assert.equal(src.includes("openai"), false);
  assert.equal(src.includes("openaiFetch"), false);
});
