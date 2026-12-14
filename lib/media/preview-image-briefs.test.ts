import assert from "node:assert/strict";
import test from "node:test";
import { buildImageAdPrompt } from "./image-prompt.ts";
import { buildOverlayFromFields, overlayHasContent } from "./image-overlay.ts";
import {
  estimatePreviewBatchCostUsd,
  PREVIEW_IMAGE_BRIEFS,
} from "./preview-image-briefs.ts";

test("five Preview briefs are ready and cost-bounded", () => {
  assert.equal(PREVIEW_IMAGE_BRIEFS.length, 5);
  const estimate = estimatePreviewBatchCostUsd();
  assert.equal(estimate.count, 5);
  assert.ok(estimate.estimatedTotalUsd > 0.15 && estimate.estimatedTotalUsd < 0.35);
  assert.match(estimate.note, /Confirmation humaine/i);
});

test("each brief builds a hybrid prompt and overlay content", () => {
  for (const brief of PREVIEW_IMAGE_BRIEFS) {
    const prompt = buildImageAdPrompt(brief.fields);
    assert.match(prompt, /HYBRID TEXT PIPELINE|Do NOT render prices/i);
    assert.match(prompt, /photorealistic/i);
    const overlay = buildOverlayFromFields(brief.fields, "bottom-bar");
    assert.equal(overlayHasContent(overlay), true);
    assert.ok(overlay.price || overlay.slogan);
  }
});
