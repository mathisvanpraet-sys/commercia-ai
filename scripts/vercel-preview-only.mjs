/**
 * Local Vercel wrapper for commercia-free-opt-preview.
 * Check-only: validates arguments and never contacts Vercel or deploys.
 */
import {
  PREVIEW_VERCEL_PROJECT,
  assertPreviewOnlyVercelArgs,
} from "../lib/ops/preview-vercel-target.ts";

const argv = process.argv.slice(2);
const vercelArgs = argv[0] === "--check" ? argv.slice(1) : argv;
const commandCheck = assertPreviewOnlyVercelArgs(vercelArgs);

if (!commandCheck.ok) {
  console.error(JSON.stringify({ ok: false, reason: commandCheck.reason, project: PREVIEW_VERCEL_PROJECT }));
  process.exit(1);
}

console.log(
  JSON.stringify({
    ok: true,
    executed: false,
    command: commandCheck.command,
    projectId: PREVIEW_VERCEL_PROJECT.projectId,
    projectName: PREVIEW_VERCEL_PROJECT.projectName,
  }),
);
