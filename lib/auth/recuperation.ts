/**
 * Shared Auth callback helpers for /auth/recuperation.
 * Never log tokens. Pure parsing only.
 */

export type RecuperationOtpType =
  | "recovery"
  | "signup"
  | "email"
  | "invite"
  | "magiclink"
  | "email_change";

export function isSignupAuthType(type: string | null | undefined): boolean {
  return type === "signup" || type === "email";
}

export function resolveOtpType(
  type: string | null | undefined,
  fallback: "recovery" | "signup" = "recovery",
): RecuperationOtpType {
  if (
    type === "recovery" ||
    type === "signup" ||
    type === "email" ||
    type === "invite" ||
    type === "magiclink" ||
    type === "email_change"
  ) {
    return type;
  }
  return fallback;
}

export function parseRecuperationSearch(search: string | URLSearchParams) {
  const params = typeof search === "string" ? new URLSearchParams(search) : search;
  return {
    code: params.get("code"),
    tokenHash: params.get("token_hash"),
    type: params.get("type"),
  };
}

export function parseRecuperationHash(hash: string) {
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  const params = new URLSearchParams(raw);
  return {
    accessToken: params.get("access_token"),
    refreshToken: params.get("refresh_token"),
    type: params.get("type"),
    error: params.get("error"),
    errorCode: params.get("error_code"),
  };
}

export function hasQueryAuthCredential(input: {
  code: string | null;
  tokenHash: string | null;
}): boolean {
  return Boolean(input.code || input.tokenHash);
}

export function hasHashAuthCredential(input: {
  accessToken: string | null;
  refreshToken: string | null;
}): boolean {
  return Boolean(input.accessToken && input.refreshToken);
}

export function hasHashAuthError(input: {
  error: string | null;
  errorCode: string | null;
}): boolean {
  return Boolean(input.error || input.errorCode);
}

/** Destination after a successful or failed Auth callback (same-origin path only). */
export function recuperationDestinationPath(input: {
  type: string | null | undefined;
  ok: boolean;
}): string {
  const signup = isSignupAuthType(input.type);
  if (signup) {
    return input.ok ? "/connexion?confirme=1" : "/connexion?erreur=lien";
  }
  return input.ok ? "/reinitialiser" : "/reinitialiser?erreur=lien";
}

/** Build API completion URL for PKCE / token_hash (never includes hash tokens). */
export function recuperationApiCompletionPath(input: {
  code: string | null;
  tokenHash: string | null;
  type: string | null;
}): string {
  const params = new URLSearchParams();
  if (input.code) params.set("code", input.code);
  if (input.tokenHash) params.set("token_hash", input.tokenHash);
  if (input.type) params.set("type", input.type);
  const q = params.toString();
  return q ? `/api/auth/recuperation?${q}` : "/api/auth/recuperation";
}
