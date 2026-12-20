import assert from "node:assert/strict";
import test from "node:test";
import {
  PREVIEW_VERCEL_PROJECT,
  assertPreviewOnlyVercelArgs,
  assertPreviewVercelLink,
  parseVercelProjectLink,
} from "./preview-vercel-target.ts";

test("accepts only the isolated Preview Vercel link", () => {
  const ok = assertPreviewVercelLink({
    projectId: PREVIEW_VERCEL_PROJECT.projectId,
    projectName: PREVIEW_VERCEL_PROJECT.projectName,
    orgId: PREVIEW_VERCEL_PROJECT.orgId,
  });
  assert.equal(ok.ok, true);

  const production = assertPreviewVercelLink({
    projectId: "prj_CgPMiKG0BVKb7vBEAthen2ZsJ8xC",
    projectName: "commercia-ai",
    orgId: PREVIEW_VERCEL_PROJECT.orgId,
  });
  assert.equal(production.ok, false);
  if (!production.ok) assert.equal(production.reason, "production_project");
});

test("rejects a missing or malformed local Vercel link", () => {
  assert.equal(parseVercelProjectLink(""), null);
  assert.equal(assertPreviewVercelLink(null).ok, false);
  const malformed = assertPreviewVercelLink({ projectId: PREVIEW_VERCEL_PROJECT.projectId });
  assert.equal(malformed.ok, false);
  if (!malformed.ok) assert.equal(malformed.reason, "malformed_link");
});

test("blocks deploy-like Vercel commands and Production targets", () => {
  assert.deepEqual(assertPreviewOnlyVercelArgs([]), { ok: false, reason: "deploy_blocked" });
  assert.deepEqual(assertPreviewOnlyVercelArgs(["deploy"]), { ok: false, reason: "deploy_blocked" });
  assert.deepEqual(assertPreviewOnlyVercelArgs(["--prod"]), { ok: false, reason: "production_target_blocked" });
  assert.deepEqual(assertPreviewOnlyVercelArgs(["env", "ls", "production"]), {
    ok: false,
    reason: "production_target_blocked",
  });
  assert.deepEqual(assertPreviewOnlyVercelArgs(["project", "inspect", "commercia-ai"]), {
    ok: false,
    reason: "forbidden_project",
  });
});

test("requires an explicit Preview project for read commands", () => {
  const missing = assertPreviewOnlyVercelArgs(["env", "ls", "--environment", "preview"]);
  assert.equal(missing.ok, false);
  if (!missing.ok) assert.equal(missing.reason, "missing_explicit_preview_project");

  const allowed = assertPreviewOnlyVercelArgs([
    "env",
    "ls",
    "-p",
    PREVIEW_VERCEL_PROJECT.projectId,
    "--environment",
    "preview",
  ]);
  assert.equal(allowed.ok, true);
});
