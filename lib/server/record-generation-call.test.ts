import assert from "node:assert/strict";
import test from "node:test";
import {
  callRecordRpc,
  isRecordRpcOverloadRetryable,
  nextRecordRpcFallbackArgs,
} from "./record-generation-call.ts";

test("6-arg missing falls back to 5-arg without dropping establishment", () => {
  const next = nextRecordRpcFallbackArgs(
    {
      p_tool: "instagram",
      p_title: "t",
      p_content: "c",
      p_demo: false,
      p_establishment_id: null,
      p_organization_id: "11111111-1111-4111-8111-111111111111",
    },
    { code: "PGRST202", message: "Could not find the function public.record_generation" },
  );
  assert.ok(next);
  assert.equal("p_organization_id" in next, false);
  assert.equal(next?.p_establishment_id, null);
});

test("ambiguous 4-arg call retries with a null 5th argument", () => {
  const next = nextRecordRpcFallbackArgs(
    { p_tool: "instagram", p_title: "t", p_content: "c", p_demo: false },
    { code: "PGRST203", message: "Could not choose the best candidate function" },
  );
  assert.equal(next?.p_establishment_id, null);
});

test("organization selection required is never retried as a 5-arg LIMIT 1 call", () => {
  assert.equal(
    isRecordRpcOverloadRetryable({ message: "organization selection required" }),
    false,
  );
  assert.equal(
    nextRecordRpcFallbackArgs(
      {
        p_tool: "instagram",
        p_demo: false,
        p_establishment_id: null,
        p_organization_id: null,
      },
      { message: "organization selection required" },
    ),
    null,
  );
});

test("callRecordRpc retries 6-arg missing then succeeds on 5-arg", async () => {
  const calls: Record<string, unknown>[] = [];
  const supabase = {
    async rpc(_fn: string, args?: Record<string, unknown>) {
      calls.push({ ...(args ?? {}) });
      if (args && "p_organization_id" in args) {
        return {
          data: null,
          error: { code: "PGRST202", message: "Could not find the function public.record_generation" },
        };
      }
      return { data: { used: 1 }, error: null };
    },
  };
  const result = await callRecordRpc(supabase, "record_generation", {
    p_tool: "instagram",
    p_title: "t",
    p_content: "c",
    p_demo: false,
    p_establishment_id: null,
    p_organization_id: null,
  });
  assert.equal(result.error, null);
  assert.equal(calls.length, 2);
  assert.equal("p_organization_id" in calls[1], false);
});
