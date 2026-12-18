/**
 * Authorized one-shot: generate the 5 Wave-final validation backgrounds via OpenAI.
 * Does NOT touch Supabase (Prod or Preview). Writes PNGs under tmp/preview-image-validation/.
 * Budget ceiling: ~$0.30 for five high-quality Flare images.
 *
 * Usage (PowerShell): load OPENAI_API_KEY only, then:
 *   npx tsx scripts/generate-preview-validation-images.ts
 */
import { mkdirSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { buildImageAdPrompt } from "../lib/media/image-prompt.ts";
import { resolveImageFormat } from "../lib/media/image-formats.ts";
import { buildOverlayFromFields } from "../lib/media/image-overlay.ts";
import {
  estimatePreviewBatchCostUsd,
  PREVIEW_IMAGE_BRIEFS,
} from "../lib/media/preview-image-briefs.ts";
import { isPreviewAiSpendLocked, mustSimulateAiProvider } from "../lib/ai/runtime.ts";
import { generateOpenAIImage } from "../lib/media/openai-image.ts";

function loadOpenAiKeyFromEnvLocal() {
  if (process.env.OPENAI_API_KEY?.trim()) return;
  const path = join(process.cwd(), ".env.local");
  if (!existsSync(path)) return;
  const text = readFileSync(path, "utf8");
  for (const line of text.split(/\r?\n/)) {
    if (!line.startsWith("OPENAI_API_KEY=")) continue;
    const value = line.slice("OPENAI_API_KEY=".length).trim();
    if (value) process.env.OPENAI_API_KEY = value;
    break;
  }
}

async function main() {
  if (mustSimulateAiProvider() || isPreviewAiSpendLocked()) {
    console.error(JSON.stringify({ ok: false, error: "preview_or_test_mode_blocks_live_images" }));
    process.exit(1);
  }
  loadOpenAiKeyFromEnvLocal();
  if (!process.env.OPENAI_API_KEY?.trim()) {
    console.error(JSON.stringify({ ok: false, error: "OPENAI_API_KEY missing" }));
    process.exit(1);
  }

  const estimate = estimatePreviewBatchCostUsd();
  console.log(
    JSON.stringify({
      phase: "estimate",
      count: estimate.count,
      estimatedTotalUsd: estimate.estimatedTotalUsd,
      budgetCeilingUsd: 0.3,
    }),
  );
  if (estimate.estimatedTotalUsd > 0.3) {
    console.error(JSON.stringify({ ok: false, error: "Estimate exceeds $0.30 ceiling" }));
    process.exit(1);
  }

  const outDir = join(process.cwd(), "tmp", "preview-image-validation");
  mkdirSync(outDir, { recursive: true });

  const results: Array<Record<string, unknown>> = [];

  for (const brief of PREVIEW_IMAGE_BRIEFS) {
    const format = resolveImageFormat(brief.fields.format);
    if (!format) {
      results.push({ id: brief.id, ok: false, error: "unknown format" });
      continue;
    }
    const prompt = buildImageAdPrompt(brief.fields);
    const overlay = buildOverlayFromFields(brief.fields, "bottom-bar");
    const started = Date.now();
    const generated = await generateOpenAIImage({ prompt, size: format.size });
    if (!generated.ok) {
      results.push({
        id: brief.id,
        ok: false,
        error: generated.error,
        status: generated.status,
        ms: Date.now() - started,
      });
      console.log(JSON.stringify(results[results.length - 1]));
      // Stop on failure to avoid burning more budget on a broken config.
      break;
    }
    const file = join(outDir, `${brief.id}-${format.size}.png`);
    writeFileSync(file, generated.bytes);
    const meta = {
      id: brief.id,
      sector: brief.sector,
      ok: true,
      file,
      bytes: generated.bytes.length,
      size: format.size,
      format: format.label,
      style: brief.fields.style,
      overlay: {
        shopName: overlay.shopName,
        title: overlay.title,
        slogan: overlay.slogan,
        price: overlay.price,
        promo: overlay.promo,
        dateLabel: overlay.dateLabel,
      },
      checklist: brief.overlayChecklist,
      evaluate: brief.evaluate,
      ms: Date.now() - started,
      note: "Background only — overlays compose client-side (hybrid pipeline).",
    };
    writeFileSync(join(outDir, `${brief.id}.meta.json`), JSON.stringify(meta, null, 2));
    results.push(meta);
    console.log(
      JSON.stringify({
        id: meta.id,
        ok: true,
        bytes: meta.bytes,
        size: meta.size,
        ms: meta.ms,
      }),
    );
  }

  const summary = {
    ok: results.every((r) => r.ok),
    generated: results.filter((r) => r.ok).length,
    failed: results.filter((r) => !r.ok).length,
    estimatedTotalUsd: estimate.estimatedTotalUsd,
    outDir,
    results,
  };
  writeFileSync(join(outDir, "summary.json"), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify({ phase: "done", ...summary, results: undefined }));
  process.exit(summary.ok ? 0 : 1);
}

main().catch((error) => {
  console.error(JSON.stringify({ ok: false, error: String(error) }));
  process.exit(1);
});
