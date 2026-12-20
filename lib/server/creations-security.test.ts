import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { shouldConsumeGenerationQuota } from "../billing/demo-quota.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");

function read(rel: string) {
  return readFileSync(join(root, rel), "utf8");
}

describe("creations isolation + demo debit safety", () => {
  it("schema: authenticated cannot INSERT creations; only select+delete", () => {
    const schema = read("supabase/schema.sql");
    assert.match(schema, /revoke all on table public\.creations from public, anon, authenticated;/i);
    assert.match(schema, /grant select, delete on table public\.creations to authenticated;/i);
    assert.doesNotMatch(
      schema,
      /grant\s+[^;]*insert[^;]*on table public\.creations to authenticated/i,
    );
    assert.doesNotMatch(
      schema,
      /grant\s+[^;]*on table public\.creations to anon/i,
    );
  });

  it("schema: RLS select/delete policies scope to auth.uid()", () => {
    const schema = read("supabase/schema.sql");
    assert.match(schema, /create policy creations_select[\s\S]*user_id = \(select auth\.uid\(\)\)/i);
    assert.match(schema, /create policy creations_delete[\s\S]*user_id = \(select auth\.uid\(\)\)/i);
    assert.doesNotMatch(schema, /create policy creations_insert/i);
  });

  it("org policy still requires membership when reading shared creations", () => {
    const org = read("supabase/add-organizations-v1.sql");
    assert.match(org, /create policy creations_select on public\.creations/i);
    assert.match(org, /user_id = \(select auth\.uid\(\)\)/);
    assert.match(org, /is_org_member\(organization_id\)/);
  });

  it("prepared hardening restores owner-only creations SELECT and hides invitation token_hash", () => {
    const creations = read("supabase/harden-creations-select-owner-v1.sql");
    const invitations = read("supabase/harden-org-invitations-select-v1.sql");
    assert.match(creations, /NEVER apply on Production/);
    assert.match(creations, /livffvwtlwlyrfqetbwz/);
    assert.match(creations, /using \(user_id = \(select auth\.uid\(\)\)\)/);
    assert.doesNotMatch(creations, /is_org_member/);
    assert.match(invitations, /token_hash/);
    assert.match(invitations, /grant select \(\s*id,/);
    assert.doesNotMatch(
      invitations,
      /grant select \([\s\S]*token_hash[\s\S]*\) on table public\.organization_invitations to authenticated/,
    );
  });

  it("saveDemoCreation forces owner user_id and demo=true without RPC debit", () => {
    const src = read("lib/server/save-demo-creation.ts");
    assert.match(src, /assertOwnerId\(input\.userId\)/);
    assert.match(src, /user_id:\s*userId/);
    assert.match(src, /demo:\s*true/);
    assert.doesNotMatch(src, /\.rpc\(/);
    assert.doesNotMatch(src, /from\("usage_months"\)/);
    assert.match(src, /createSupabaseAdminClient/);
  });

  it("generate demo path skips consumeQuota and never calls record_generation there", () => {
    const src = read("app/api/generate/route.ts");
    assert.match(src, /shouldConsumeGenerationQuota/);
    assert.match(src, /if \(!consumeQuota\) \{[\s\S]*saveDemoCreationSupabase/);
    assert.match(src, /saveDemoCreationLocal/);
    // Live path still debits via RPC with p_demo false
    assert.match(src, /p_demo:\s*false/);
  });

  it("duplicate API ownership-checks before service-role insert", () => {
    const src = read("app/api/creations/[id]/duplicate/route.ts");
    assert.match(src, /context\.authUser\.id/);
    assert.match(src, /\.eq\("user_id", context\.authUser\.id\)/);
    assert.match(src, /user_id:\s*context\.authUser\.id/);
    assert.match(src, /createSupabaseAdminClient/);
  });

  it("DELETE creation requires owner user_id filter on supabase path", () => {
    const src = read("app/api/creations/[id]/route.ts");
    assert.match(src, /\.eq\("user_id", context\.authUser\.id\)/);
    assert.match(
      src,
      /\.select\("id, content, user_id"\)[\s\S]*\.eq\("id", id\)[\s\S]*\.eq\("user_id", context\.authUser\.id\)/,
    );
    assert.match(src, /existing\.user_id !== context\.authUser\.id/);
    const readIdx = src.indexOf('.select("id, content, user_id")');
    const parseIdx = src.indexOf("parseVideoContent(existing.content");
    assert.ok(readIdx >= 0 && parseIdx > readIdx);
  });

  it("demo mode never consumes free quota (unit)", () => {
    const prevEnv = process.env.VERCEL_ENV;
    const prevUrl = process.env.SUPABASE_URL;
    const prevPublic = process.env.NEXT_PUBLIC_SUPABASE_URL;
    process.env.VERCEL_ENV = "production";
    process.env.SUPABASE_URL = "https://syptbvgoahwbhxqotmdr.supabase.co";
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    try {
      assert.equal(shouldConsumeGenerationQuota({ demo: true }), false);
      assert.equal(shouldConsumeGenerationQuota({ demo: true, admin: false }), false);
      assert.equal(shouldConsumeGenerationQuota({ demo: false }), true);
    } finally {
      if (prevEnv === undefined) delete process.env.VERCEL_ENV;
      else process.env.VERCEL_ENV = prevEnv;
      if (prevUrl === undefined) delete process.env.SUPABASE_URL;
      else process.env.SUPABASE_URL = prevUrl;
      if (prevPublic === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
      else process.env.NEXT_PUBLIC_SUPABASE_URL = prevPublic;
    }
  });

  it("proposal SQL is Preview-gated and does not grant insert to authenticated", () => {
    const sql = read("supabase/proposal-grant-creations-service-role-v1.sql");
    assert.match(sql, /PROPOSAL ONLY/i);
    assert.match(sql, /NEVER Production/i);
    assert.match(sql, /livffvwtlwlyrfqetbwz/);
    assert.match(sql, /grant select, insert on table public\.creations to service_role;/i);
    assert.doesNotMatch(
      sql,
      /^\s*grant\s+[^;]*\bdelete\b[^;]*on table public\.creations to service_role\s*;/im,
    );
    assert.doesNotMatch(
      sql,
      /^\s*grant\s+[^;]*\bon table public\.creations to authenticated\s*;/im,
    );
    assert.doesNotMatch(sql, /drop table/i);
    assert.doesNotMatch(sql, /disable row level security/i);
  });

  it("readonly verify script exists for Preview grant inventory", () => {
    const sql = read("supabase/verify-creations-grants-preview-readonly.sql");
    assert.match(sql, /READONLY/i);
    assert.match(sql, /has_table_privilege\('service_role', 'public\.creations', 'INSERT'\)/);
    assert.match(sql, /has_table_privilege\('authenticated', 'public\.creations', 'INSERT'\)/);
    assert.doesNotMatch(sql, /^\s*grant\s+/im);
    assert.doesNotMatch(sql, /^\s*insert\s+into/im);
  });
});
