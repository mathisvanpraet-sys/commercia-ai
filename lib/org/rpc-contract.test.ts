import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

function read(rel: string) {
  return readFileSync(join(root, rel), "utf8");
}

describe("Wave 7 SQL ↔ API RPC contract", () => {
  const sql = read("supabase/add-org-shared-quotas-v1.sql");
  const generate = read("app/api/generate/route.ts");
  const image = read("app/api/media/image/route.ts");
  const avis = read("app/api/avis/route.ts");
  const calendrier = read("app/api/calendrier/route.ts");
  const plv = read("app/api/media/plv/route.ts");
  const account = read("lib/supabase/account-record.ts");

  it("SQL exposes 5-arg record_generation with p_establishment_id default", () => {
    assert.match(sql, /create or replace function public\.record_generation\(/);
    assert.match(sql, /p_establishment_id uuid default null/);
    assert.match(sql, /drop function if exists public\.record_generation\(text, text, text, boolean\);/);
    assert.match(sql, /org_billing_for_user/);
    assert.match(sql, /for update/i);
    assert.match(sql, /org role cannot generate/);
  });

  it("SQL exposes 5-arg record_image_creation with shared billing", () => {
    assert.match(sql, /create or replace function public\.record_image_creation\(/);
    assert.match(sql, /drop function if exists public\.record_image_creation\(text, text, text, boolean\);/);
    assert.match(sql, /record_video_creation/);
  });

  it("API routes call RPCs with matching named args via overload-safe helper", () => {
    for (const src of [generate, avis, calendrier]) {
      assert.match(src, /rpcEstablishmentAware/);
      assert.match(src, /p_tool:/);
      assert.match(src, /p_title:/);
      assert.match(src, /p_content:/);
      assert.match(src, /p_demo:\s*false/);
      assert.match(src, /"record_generation"/);
    }
    for (const src of [image, plv]) {
      assert.match(src, /rpcEstablishmentAware/);
      assert.match(src, /"record_image_creation"/);
    }
  });

  it("generate only debits after successful composition", () => {
    const composeIdx = generate.indexOf("composeResult(");
    const rpcIdx = generate.indexOf("rpcEstablishmentAware(");
    assert.ok(composeIdx > 0 && rpcIdx > composeIdx);
    assert.match(generate, /if \("error" in composed\)/);
  });

  it("account loader overlays billing owner quotas for org members", () => {
    assert.match(account, /loadSharedOrgBilling/);
    assert.match(account, /billing_user_id/);
    assert.match(account, /sharedQuotas:\s*true/);
  });
});
