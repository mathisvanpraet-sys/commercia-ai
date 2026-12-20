import assert from "node:assert/strict";
import test from "node:test";
import { isMissingNamedRpc } from "./missing-rpc.ts";

test("missing RPC requires the function or table name", () => {
  assert.equal(
    isMissingNamedRpc(
      { code: "PGRST202", message: "Could not find the function public.list_own_tester_feedback" },
      "list_own_tester_feedback",
    ),
    true,
  );
  assert.equal(
    isMissingNamedRpc({ code: "PGRST202", message: "Could not find the function" }, "list_own_tester_feedback"),
    false,
  );
  assert.equal(
    isMissingNamedRpc({ code: "PGRST205", message: "Could not find the table in the schema cache" }, "tester_feedback"),
    false,
  );
  assert.equal(
    isMissingNamedRpc(
      { code: "PGRST205", message: "Could not find the table public.tester_feedback" },
      "tester_feedback",
    ),
    true,
  );
  assert.equal(
    isMissingNamedRpc(
      { code: "42501", message: "permission denied for function submit_tester_feedback" },
      "submit_tester_feedback",
    ),
    false,
  );
});
