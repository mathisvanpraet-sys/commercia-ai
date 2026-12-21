/**
 * Fail-closed local check: .vercel/project.json must target commercia-free-opt-preview only.
 * Prints project identity fields only. Never reads env files or secrets.
 */
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import {
  PREVIEW_VERCEL_PROJECT,
  assertPreviewVercelLink,
  parseVercelProjectLink,
} from "../lib/ops/preview-vercel-target.ts";

const linkPath = resolve(".vercel/project.json");
if (!existsSync(linkPath)) {
  console.error(JSON.stringify({ ok: false, reason: "missing_link" }));
  process.exit(1);
}

const parsed = parseVercelProjectLink(readFileSync(linkPath, "utf8"));
const check = assertPreviewVercelLink(parsed);
if (!check.ok) {
  console.error(
    JSON.stringify({
      ok: false,
      reason: check.reason,
      expected: PREVIEW_VERCEL_PROJECT,
    }),
  );
  process.exit(1);
}

const envProjectId = (process.env.VERCEL_PROJECT_ID || "").trim();
if (envProjectId && envProjectId !== PREVIEW_VERCEL_PROJECT.projectId) {
  console.error(JSON.stringify({ ok: false, reason: "env_project_override_mismatch" }));
  process.exit(1);
}

console.log(
  JSON.stringify({
    ok: true,
    projectId: check.projectId,
    projectName: check.projectName,
    orgId: check.orgId,
  }),
);
