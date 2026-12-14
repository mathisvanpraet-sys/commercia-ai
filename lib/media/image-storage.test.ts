import assert from "node:assert/strict";
import test from "node:test";
import { buildImageObjectPath, CREATION_IMAGES_BUCKET } from "./image-storage.ts";

test("image object path is userId/uuid.ext", () => {
  const path = buildImageObjectPath("11111111-2222-3333-4444-555555555555", "image/png");
  assert.match(path, /^11111111-2222-3333-4444-555555555555\/[0-9a-f-]+\.png$/i);
  assert.equal(CREATION_IMAGES_BUCKET, "creation-images");
});

test("jpeg and webp extensions", () => {
  assert.match(buildImageObjectPath("u", "image/jpeg"), /\.jpg$/);
  assert.match(buildImageObjectPath("u", "image/webp"), /\.webp$/);
});

test("plv-bg prefix isolates background uploads", () => {
  const path = buildImageObjectPath("user-1", "image/png", { prefix: "plv-bg" });
  assert.match(path, /^user-1\/plv-bg\/[0-9a-f-]+\.png$/i);
});
