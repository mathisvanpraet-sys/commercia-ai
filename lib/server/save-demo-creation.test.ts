import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");

function read(rel: string) {
  return readFileSync(join(root, rel), "utf8");
}

describe("demo creation history (no quota debit)", () => {
  it("save-demo-creation inserts demo=true and never calls record_generation", () => {
    const src = read("lib/server/save-demo-creation.ts");
    assert.match(src, /demo:\s*true/);
    assert.match(src, /assertOwnerId\(input\.userId\)/);
    assert.match(src, /user_id:\s*userId/);
    assert.match(src, /\.insert\(/);
    assert.doesNotMatch(src, /\.rpc\(/);
    assert.doesNotMatch(src, /from\("usage_months"\)/);
    assert.match(src, /createSupabaseAdminClient/);
    assert.match(src, /without calling `record_generation`/);
  });

  it("generate route persists demo via saveDemoCreation* without consumeQuota RPC", () => {
    const src = read("app/api/generate/route.ts");
    assert.match(src, /saveDemoCreationSupabase/);
    assert.match(src, /saveDemoCreationLocal/);
    assert.match(src, /if \(!consumeQuota\)/);
    assert.match(src, /shouldConsumeGenerationQuota/);
    assert.match(src, /persisted:\s*Boolean\(saved\?\.id\)/);
    assert.match(src, /persisted:\s*true/);
    // Live path still uses record_generation with p_demo false
    assert.match(src, /p_demo:\s*false/);
  });

  it("documents SQL alternative without requiring a migration now", () => {
    const doc = read("docs/testers/demo-creation-history.md");
    assert.match(doc, /record_demo_creation/);
    assert.match(doc, /PROPOSAL ONLY/);
    assert.match(doc, /generation_count/);
    assert.match(doc, /proposal-grant-creations-service-role-v1\.sql/);
    assert.match(doc, /verify-creations-grants-preview-readonly\.sql/);
  });
});
