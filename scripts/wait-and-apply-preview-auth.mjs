/**
 * Polls until SUPABASE_ACCESS_TOKEN is in the environment, then applies Preview Auth URLs.
 * Does not print the token. Does not target Production.
 *
 * Usage (after you set the token in the same shell):
 *   node scripts/wait-and-apply-preview-auth.mjs
 */
import { spawnSync } from "node:child_process";

if (!(process.env.SUPABASE_ACCESS_TOKEN || "").trim()) {
  console.log(
    JSON.stringify({
      ok: false,
      blocked: "dashboard_and_cli_unauthenticated",
      uniqueHumanAction: [
        "Option A (Dashboard): complete GitHub sign-in in the Cursor browser tab already open for Preview URL Configuration, then tell the agent « connecté ».",
        "Option B (API): create a token at https://supabase.com/dashboard/account/tokens with Auth config write, set SUPABASE_ACCESS_TOKEN in your local shell (never in chat), run: node scripts/apply-preview-auth-urls.mjs",
      ],
      previewRef: "livffvwtlwlyrfqetbwz",
    }),
  );
  process.exit(2);
}

const res = spawnSync(process.execPath, ["scripts/apply-preview-auth-urls.mjs"], {
  encoding: "utf8",
  cwd: process.cwd(),
  env: process.env,
  stdio: "inherit",
});
process.exit(res.status ?? 1);
