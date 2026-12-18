import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

test("OpenAI image client defaults Flare high quality without forced complexity", () => {
  const source = readFileSync(join(process.cwd(), "lib/media/openai-image.ts"), "utf8");
  assert.match(source, /gpt-image-2\.5-flare/);
  assert.match(source, /QUALITY = "high"/);
  assert.match(source, /COMPLEXITY:.*"low".*"medium".*"high".*null = null/);
  assert.match(source, /\.\.\.\(COMPLEXITY \? \{ complexity: COMPLEXITY \} : \{\}\)/);
  assert.match(source, /openaiFetch/);
  assert.equal(source.includes("api.openai.com"), false);
});
