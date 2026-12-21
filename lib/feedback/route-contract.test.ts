import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("feedback API treats missing table/RPC as fallback and lists own rows", async () => {
  const src = await readFile(new URL("../../app/api/feedback/route.ts", import.meta.url), "utf8");
  assert.match(src, /isMissingNamedRpc/);
  assert.match(src, /isMissingNamedRelation/);
  assert.match(src, /list_own_tester_feedback/);
  assert.match(src, /submit_tester_feedback/);
  assert.match(src, /tester_feedback/);
  assert.match(src, /contact_fallback/);
  assert.match(src, /export async function GET/);
  assert.doesNotMatch(src, /error\.code === "PGRST205"/);
  assert.doesNotMatch(src, /message\.includes\("could not find"\)/);
});

test("tester_feedback SQL stays Preview-only, RLS forced, no destructive statements", async () => {
  const sql = await readFile(
    new URL("../../supabase/add-tester-feedback-v1.sql", import.meta.url),
    "utf8",
  );
  assert.match(sql, /livffvwtlwlyrfqetbwz/);
  assert.match(sql, /NEVER apply on Production/);
  assert.match(sql, /force row level security/i);
  assert.match(sql, /list_own_tester_feedback/);
  assert.doesNotMatch(sql, /^\s*drop\s+/im);
  assert.doesNotMatch(sql, /^\s*truncate\s+/im);
  assert.doesNotMatch(sql, /^\s*delete\s+from/im);
});
