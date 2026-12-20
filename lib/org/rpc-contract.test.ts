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
  const compat = read("supabase/add-org-shared-quotas-compat-v1.sql");
  const lowlock = read("supabase/sync-plan-access-v2-lowlock.sql");
  const generate = read("app/api/generate/route.ts");
  const image = read("app/api/media/image/route.ts");
  const avis = read("app/api/avis/route.ts");
  const calendrier = read("app/api/calendrier/route.ts");
  const plv = read("app/api/media/plv/route.ts");
  const video = read("app/api/media/video/route.ts");
  const account = read("lib/supabase/account-record.ts");

  it("SQL exposes 5-arg record_generation with p_establishment_id default", () => {
    assert.match(sql, /create or replace function public\.record_generation\(/);
    assert.match(sql, /p_establishment_id uuid default null/);
    assert.match(sql, /drop function if exists public\.record_generation\(text, text, text, boolean\);/);
    assert.match(sql, /org_billing_for_user/);
    assert.match(sql, /for update/i);
    assert.match(sql, /org role cannot generate/);
    assert.match(sql, /demo generations must not use record_generation/);
    assert.doesNotMatch(sql, /coalesce\(p_demo,\s*true\)/);
  });

  it("SQL exposes 5-arg record_image_creation with shared billing", () => {
    assert.match(sql, /create or replace function public\.record_image_creation\(/);
    assert.match(sql, /drop function if exists public\.record_image_creation\(text, text, text, boolean\);/);
    assert.match(sql, /record_video_creation/);
  });

  it("API routes call RPCs with matching named args", () => {
    for (const src of [generate, avis, calendrier]) {
      assert.match(src, /callRecordRpc\(/);
      assert.match(src, /admin \? "record_admin_generation" : "record_generation"/);
      assert.match(src, /p_tool:/);
      assert.match(src, /p_title:/);
      assert.match(src, /p_content:/);
      assert.match(src, /p_demo:/);
      assert.match(src, /attachRecordRpcScope|attachEstablishmentRpcArg/);
    }
    for (const src of [image, plv]) {
      assert.match(src, /callRecordRpc\([\s\S]*"record_image_creation"/);
      assert.match(src, /attachRecordRpcScope|attachEstablishmentRpcArg/);
    }
  });

  it("generate only debits after successful composition", () => {
    const composeIdx = generate.indexOf("composeResult(");
    const rpcIdx = generate.indexOf("callRecordRpc(");
    assert.ok(composeIdx > 0 && rpcIdx > composeIdx);
    assert.match(generate, /if \("error" in composed\)/);
  });

  it("account loader overlays billing owner quotas for org members", () => {
    assert.match(account, /loadSharedOrgBilling/);
    assert.match(account, /resolveMembershipForUser/);
    assert.match(account, /billingUserId/);
    assert.match(account, /sharedQuotas:\s*true/);
    assert.match(account, /selfBilling/);
    assert.match(account, /usageResult\.data\?\.generation_count/);
  });

  it("compat SQL keeps 4-arg wrappers and does not DROP them", () => {
    assert.doesNotMatch(
      compat,
      /^\s*drop function if exists public\.record_generation\(text, text, text, boolean\);/im,
    );
    assert.doesNotMatch(
      compat,
      /^\s*drop function if exists public\.record_image_creation\(text, text, text, boolean\);/im,
    );
    assert.match(compat, /COMPAT WRAPPERS/);
    assert.match(compat, /null::uuid/);
    assert.match(compat, /p_establishment_id uuid default null/);
  });

  it("API uses attachEstablishmentRpcArg (Preview null disambiguation, Prod omit)", () => {
    assert.match(generate, /attachRecordRpcScope\(rpcArgs,\s*\{\s*establishmentId,\s*organizationId\s*\}\)/);
    assert.match(image, /attachRecordRpcScope\(rpcArgs,\s*\{\s*establishmentId,\s*organizationId\s*\}\)/);
    assert.match(plv, /attachRecordRpcScope\(rpcArgs,\s*\{\s*establishmentId,\s*organizationId\s*\}\)/);
    assert.match(avis, /attachRecordRpcScope\(rpcArgs,\s*\{\s*establishmentId,\s*organizationId\s*\}\)/);
    assert.match(calendrier, /attachRecordRpcScope\(rpcArgs,\s*\{\s*establishmentId,\s*organizationId\s*\}\)/);
    assert.match(video, /attachRecordRpcScope\(rpcArgs,\s*\{\s*establishmentId:\s*null,\s*organizationId:\s*orgGate\.organizationId\s*\}\)/);
    assert.match(avis, /record_admin_generation/);
    assert.match(calendrier, /record_admin_generation/);
  });

  it("low-lock CHECK uses NOT VALID then VALIDATE then rename", () => {
    assert.match(lowlock, /creations_tool_check_v2/);
    assert.match(lowlock, /not valid/i);
    assert.match(lowlock, /validate constraint creations_tool_check_v2/i);
    assert.match(lowlock, /rename constraint creations_tool_check_v2 to creations_tool_check/i);
    assert.match(lowlock, /drop constraint if exists creations_tool_check/i);
  });
});
