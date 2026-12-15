import assert from "node:assert/strict";
import test from "node:test";
import {
  buildVideoObjectPath,
  CREATION_VIDEOS_BUCKET,
  isPrivateVideoStoragePath,
} from "./video-storage.ts";
import { parseVideoContent, serializeVideoContent } from "./video-content.ts";

test("creation-videos bucket id is private marker", () => {
  assert.equal(CREATION_VIDEOS_BUCKET, "creation-videos");
});

test("buildVideoObjectPath scopes under userId", () => {
  const path = buildVideoObjectPath("user-abc", "video/mp4");
  assert.match(path, /^user-abc\/.+\.mp4$/);
  assert.equal(isPrivateVideoStoragePath(path), true);
});

test("rejects mock openai and public URLs as storage paths", () => {
  assert.equal(isPrivateVideoStoragePath("mock://video/x.mp4"), false);
  assert.equal(isPrivateVideoStoragePath("openai://abc"), false);
  assert.equal(isPrivateVideoStoragePath("https://cdn.example/v.mp4"), false);
  assert.equal(isPrivateVideoStoragePath(""), false);
});

test("serialize/parse video creation content", () => {
  const raw = serializeVideoContent({
    kind: "video",
    jobId: "j1",
    format: "9:16",
    provider: "openai",
    durationSeconds: 5,
    status: "completed",
    videoPath: "user-1/file.mp4",
  });
  const parsed = parseVideoContent(raw);
  assert.equal(parsed?.kind, "video");
  assert.equal(parsed?.videoPath, "user-1/file.mp4");
  assert.equal(parseVideoContent("{}"), null);
});
