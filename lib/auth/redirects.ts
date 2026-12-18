/**
 * Canonical Auth callback paths for Supabase emailRedirectTo / redirectTo.
 * Signup confirm and password recovery both land on /auth/recuperation.
 */

export const AUTH_CALLBACK_PATH = "/auth/recuperation";

/** Keep post-login redirects on-site (open-redirect safe). */
export function safeNextPath(value: string | null | undefined, fallback = "/dashboard") {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return fallback;
  }
  if (value.includes("://") || value.includes("@")) {
    return fallback;
  }
  return value;
}

/** Signup / email confirmation redirect (PKCE or token_hash). */
export function authSignupRedirectTo(origin: string): string {
  const base = origin.replace(/\/$/, "");
  return `${base}${AUTH_CALLBACK_PATH}?type=signup`;
}

/** Password recovery redirect. */
export function authRecoveryRedirectTo(origin: string): string {
  const base = origin.replace(/\/$/, "");
  return `${base}${AUTH_CALLBACK_PATH}`;
}
