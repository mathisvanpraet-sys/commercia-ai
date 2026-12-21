import assert from "node:assert/strict";
import test from "node:test";
import { classifyRecordRpcError } from "./record-rpc-error.ts";

const fallback = "Enregistrement impossible. Aucun crédit n'a été validé.";

test("maps multi-org selection, foreign, suspended and inaccessible RPC errors", () => {
  assert.equal(classifyRecordRpcError({ message: "organization selection required" }, fallback).status, 409);
  assert.equal(
    classifyRecordRpcError({ message: "organization selection required" }, fallback).code,
    "organization_selection_required",
  );
  assert.equal(classifyRecordRpcError({ message: "organization forbidden" }, fallback).status, 403);
  assert.equal(classifyRecordRpcError({ message: "organization suspended" }, fallback).status, 410);
  assert.equal(classifyRecordRpcError({ message: "organization inaccessible" }, fallback).status, 404);
});

test("maps viewer, establishment, quota and missing function RPC errors", () => {
  assert.equal(classifyRecordRpcError({ message: "org role cannot generate" }, fallback).kind, "org_role");
  assert.equal(classifyRecordRpcError({ message: "establishment not in organization" }, fallback).status, 400);
  assert.equal(classifyRecordRpcError({ message: "monthly quota reached" }, fallback).kind, "quota");
  assert.equal(classifyRecordRpcError({ message: "monthly image quota reached" }, fallback).kind, "quota");
  assert.equal(classifyRecordRpcError({ message: "monthly video quota reached" }, fallback).kind, "quota");
  assert.equal(
    classifyRecordRpcError({ code: "PGRST202", message: "Could not find the function" }, fallback).status,
    503,
  );
  assert.equal(
    classifyRecordRpcError(
      { code: "PGRST203", message: "Could not choose the best candidate function" },
      fallback,
    ).status,
    503,
  );
});

test("does not treat a generic failure as a successful debit", () => {
  const classified = classifyRecordRpcError({ message: "quota row missing" }, fallback);
  assert.equal(classified.status, 400);
  assert.equal(classified.error, fallback);
});

test("maps the SQL caller-binding exception without treating unrelated words as org denial", () => {
  assert.equal(classifyRecordRpcError({ message: "forbidden" }, fallback).code, "organization_forbidden");
  const unrelated = classifyRecordRpcError({ message: "planner unavailable" }, fallback);
  assert.equal(unrelated.kind, "generic");
  assert.equal(unrelated.status, 400);
});
