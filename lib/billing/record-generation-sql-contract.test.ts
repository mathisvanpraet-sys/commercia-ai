import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { effectivePlan } from "./entitlements.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

function read(rel: string) {
  return readFileSync(join(root, rel), "utf8");
}

/** Extract the record_generation(4) body from A2 (best-effort for contract checks). */
function recordGenerationBody(sql: string): string {
  const marker = "create or replace function public.record_generation(";
  const start = sql.indexOf(marker);
  assert.ok(start >= 0, "record_generation definition missing");
  const end = sql.indexOf("$$;", start);
  assert.ok(end > start, "record_generation body terminator missing");
  return sql.slice(start, end);
}

describe("A2 record_generation SQL fail-closed contract", () => {
  const a2 = read("supabase/harden-stripe-grace-entitlements.sql");
  const a3 = read("supabase/harden-stripe-paused-entitlements-v1.sql");
  const post = read("supabase/verify-prod-post-steps-readonly.sql");
  const waveA = read("supabase/verify-prod-wave-a-readonly.sql");
  const body = recordGenerationBody(a2);

  it("keeps SECURITY DEFINER + fixed search_path + authenticated-only execute", () => {
    assert.match(body, /security definer/i);
    assert.match(body, /set search_path = public/i);
    assert.match(a2, /revoke all on function public\.record_generation\(text, text, text, boolean\) from public, anon;/i);
    assert.match(
      a2,
      /grant execute on function public\.record_generation\(text, text, text, boolean\) to authenticated;/i,
    );
  });

  it("rejects p_demo so RPC cannot debit demo generations", () => {
    assert.match(body, /demo generations must not use record_generation/i);
    assert.match(body, /if coalesce\(p_demo, false\) then/);
    // Live inserts must not default demo=true (historical footgun).
    assert.match(body, /values \(uid, p_tool, btrim\(p_title\), p_content, false\)/);
    assert.doesNotMatch(body, /coalesce\(p_demo,\s*true\)/);
  });

  it("effective_subscription_plan blocks cross-user reads for authenticated callers", () => {
    for (const src of [
      a3,
      read("supabase/sync-plan-access-v2.sql"),
      read("supabase/sync-plan-access-v2-after-lowlock.sql"),
    ]) {
      assert.match(src, /p_user_id is distinct from auth\.uid\(\)/);
      assert.match(src, /raise exception 'forbidden'/);
      // Org shared quotas need billing_user_id lookups for non-owner members.
      assert.match(src, /organization_members/);
      assert.match(src, /billing_user_id = p_user_id/);
    }
  });

  it("materializes expired past_due/unpaid grace before entitlement checks", () => {
    assert.match(body, /stripe_grace_expires_at <= timezone\('utc', now\(\)\)/);
    assert.match(body, /stripe_status in \('past_due', 'unpaid'\)/);
    const materializeIdx = body.indexOf("Materialize expired payment-failure grace");
    const failClosedIdx = body.indexOf("Fail closed: paused");
    assert.ok(materializeIdx >= 0 && failClosedIdx > materializeIdx);
  });

  it("fail-closes paused, canceled, and incomplete_expired in the RPC path", () => {
    assert.match(
      body,
      /in \('paused', 'canceled', 'incomplete_expired'\)/,
    );
    for (const status of ["paused", "canceled", "incomplete_expired"] as const) {
      assert.match(body, new RegExp(`'${status}'`));
    }
  });

  it("preserves active past_due/unpaid grace (paid plan when clock still future)", () => {
    assert.match(body, /in \('past_due', 'unpaid'\)/);
    assert.match(
      body,
      /if row_grace is null or row_grace <= timezone\('utc', now\(\)\) then/,
    );
    // Must not blanket-deny past_due (that would kill grace).
    assert.doesNotMatch(
      body,
      /in \('paused', 'canceled', 'incomplete_expired', 'past_due'/,
    );
  });

  it("mirrors A3 effective_subscription_plan deny statuses", () => {
    assert.match(
      a3,
      /in \('paused', 'canceled', 'incomplete_expired'\)/,
    );
    const a3Triple = a3.match(/in \('paused', 'canceled', 'incomplete_expired'\)/)?.[0];
    const a2Triple = body.match(/in \('paused', 'canceled', 'incomplete_expired'\)/)?.[0];
    assert.equal(a2Triple, a3Triple);
  });

  it("post-step and wave_a verifies detect missing deny statuses on record_generation", () => {
    for (const src of [post, waveA]) {
      assert.match(src, /record_generation_mentions_paused/);
      assert.match(src, /record_generation_mentions_canceled/);
      assert.match(src, /record_generation_mentions_incomplete_expired/);
      assert.match(
        src,
        /pg_get_functiondef\('public\.record_generation\(text, text, text, boolean\)'::regprocedure\)[\s\S]*?incomplete_expired/,
      );
    }
  });

  it("TS entitlements stay aligned for forbidden statuses + grace", () => {
    const now = new Date("2026-12-16T21:00:00.000Z");
    assert.equal(
      effectivePlan({ plan: "premium", stripeStatus: "paused", graceExpiresAt: null }, now),
      "free",
    );
    assert.equal(
      effectivePlan({ plan: "pro", stripeStatus: "canceled", graceExpiresAt: null }, now),
      "free",
    );
    assert.equal(
      effectivePlan(
        { plan: "business", stripeStatus: "incomplete_expired", graceExpiresAt: null },
        now,
      ),
      "free",
    );
    assert.equal(
      effectivePlan(
        {
          plan: "premium",
          stripeStatus: "past_due",
          graceExpiresAt: "2026-12-23T21:00:00.000Z",
        },
        now,
      ),
      "premium",
    );
    assert.equal(
      effectivePlan(
        {
          plan: "premium",
          stripeStatus: "past_due",
          graceExpiresAt: "2026-12-15T21:00:00.000Z",
        },
        now,
      ),
      "free",
    );
    assert.equal(
      effectivePlan({ plan: "premium", stripeStatus: "active", graceExpiresAt: null }, now),
      "premium",
    );
  });
});
