import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

function read(rel: string) {
  return readFileSync(join(root, rel), "utf8");
}

/** First record_generation(...) body in a Wave 7 SQL file (5-arg overload). */
function firstRecordGenerationBody(sql: string): string {
  const marker = "create or replace function public.record_generation(";
  const start = sql.indexOf(marker);
  assert.ok(start >= 0, "record_generation definition missing");
  const end = sql.indexOf("$$;", start);
  assert.ok(end > start, "record_generation body terminator missing");
  return sql.slice(start, end);
}

describe("Wave 7 record_generation(5) security contract", () => {
  const v1 = read("supabase/add-org-shared-quotas-v1.sql");
  const compat = read("supabase/add-org-shared-quotas-compat-v1.sql");
  const proposal = read("supabase/proposal-preview-org-rg5-demo-and-idor-v1.sql");
  const body = firstRecordGenerationBody(v1);
  const compatBody = firstRecordGenerationBody(compat);
  const proposalBody = firstRecordGenerationBody(proposal);

  it("rejects p_demo before any usage_months debit", () => {
    for (const src of [body, compatBody, proposalBody]) {
      assert.match(src, /demo generations must not use record_generation/i);
      assert.match(src, /if coalesce\(p_demo, false\) then/);
      const rejectIdx = src.indexOf("demo generations must not use record_generation");
      const debitIdx = src.toLowerCase().indexOf("generation_count = generation_count + 1");
      assert.ok(rejectIdx >= 0 && debitIdx > rejectIdx, "demo reject must precede debit");
    }
  });

  it("never inserts coalesce(p_demo, true) and stores demo=false on live debit", () => {
    for (const src of [body, compatBody, proposalBody]) {
      assert.doesNotMatch(src, /coalesce\(p_demo,\s*true\)/);
      assert.match(src, /btrim\(p_title\),\s*\n\s*p_content,\s*\n\s*false,/);
    }
  });

  it("requires auth.uid and org membership / role before debiting billing_user_id", () => {
    for (const src of [body, compatBody, proposalBody]) {
      assert.match(src, /uid uuid := auth\.uid\(\)/);
      assert.match(src, /authentication required/);
      assert.match(src, /org_billing_for_user\(uid\)/);
      assert.match(src, /org role cannot generate/);
      assert.match(src, /establishment not in organization/);
      assert.match(src, /billing_uid/);
      assert.match(src, /for update/i);
    }
  });

  it("EXECUTE is authenticated-only (anon/public revoked)", () => {
    for (const src of [v1, compat, proposal]) {
      assert.match(
        src,
        /revoke all on function public\.record_generation\(text, text, text, boolean, uuid\) from public, anon;/i,
      );
      assert.match(
        src,
        /grant execute on function public\.record_generation\(text, text, text, boolean, uuid\) to authenticated;/i,
      );
    }
  });

  it("proposal restores org-aware IDOR on effective_subscription_plan", () => {
    assert.match(proposal, /organization_members/);
    assert.match(proposal, /billing_user_id = p_user_id/);
    assert.match(proposal, /raise exception 'forbidden'/);
  });

  it("API live paths send p_demo:false and attachEstablishmentRpcArg", () => {
    const generate = read("app/api/generate/route.ts");
    const avis = read("app/api/avis/route.ts");
    const calendrier = read("app/api/calendrier/route.ts");
    for (const src of [generate, avis, calendrier]) {
      assert.match(src, /p_demo:\s*false/);
      assert.match(src, /attachRecordRpcScope|attachEstablishmentRpcArg/);
    }
    assert.match(generate, /if \(!consumeQuota\)/);
    assert.match(generate, /saveDemoCreationSupabase/);
    assert.doesNotMatch(
      generate.slice(generate.indexOf("if (!consumeQuota)"), generate.indexOf("callRecordRpc(")),
      /record_generation/,
    );
  });
});
