/**
 * Allowed Vercel Preview deploy base URL for local diagnostic scripts.
 * Must stay aligned with scripts/check-preview-supabase-env.ps1.
 */
export const EXPECTED_PREVIEW_DEPLOY_HOST =
  "commercia-ai-git-stripe-test-mathisvanpraet-6611.vercel.app";

/** Substring that must never appear in a diagnostic target (Production Supabase). */
export const FORBIDDEN_PROD_SUPABASE_HOST = "syptbvgoahwbhxqotmdr.supabase.co";

export type PreviewDeployUrlCheck =
  | { ok: true; origin: string; host: string }
  | { ok: false; reason: "empty" | "malformed" | "not_https" | "host_mismatch" | "prod_supabase_forbidden" };

/**
 * Fail-closed: only the exact known stripe-test Preview Vercel host is allowed.
 * Rejects Production Supabase host anywhere in the URL string.
 */
export function assertAllowedPreviewDeployUrl(raw: string | null | undefined): PreviewDeployUrlCheck {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return { ok: false, reason: "empty" };

  const lower = trimmed.toLowerCase();
  if (lower.includes(FORBIDDEN_PROD_SUPABASE_HOST)) {
    return { ok: false, reason: "prod_supabase_forbidden" };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, reason: "malformed" };
  }

  if (parsed.protocol !== "https:") return { ok: false, reason: "not_https" };
  if (parsed.username || parsed.password) return { ok: false, reason: "malformed" };

  const host = parsed.hostname.toLowerCase();
  if (host !== EXPECTED_PREVIEW_DEPLOY_HOST) {
    return { ok: false, reason: "host_mismatch" };
  }

  return {
    ok: true,
    origin: `${parsed.protocol}//${parsed.host}`.replace(/\/$/, ""),
    host,
  };
}
