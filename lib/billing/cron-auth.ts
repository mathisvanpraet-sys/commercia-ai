import { timingSafeEqual } from "node:crypto";

/** Minimum length for CRON_SECRET (Preview manual GET / Production Vercel Cron). */
export const CRON_SECRET_MIN_LENGTH = 16;

/** Safe auth diagnostics — never includes secret values or lengths of the secret beyond validity. */
export type CronAuthProbe = {
  secretConfigured: boolean;
  secretLengthValid: boolean;
  bearerProvided: boolean;
  authorizationFormatValid: boolean;
};

/**
 * Non-sensitive probe of cron Bearer auth state.
 * Does not reveal the secret, its length in characters, or any prefix/suffix.
 */
export function probeCronAuth(
  request: Request,
  secretRaw: string | null | undefined = process.env.CRON_SECRET,
): CronAuthProbe {
  const secret = secretRaw?.trim() ?? "";
  const header = request.headers.get("authorization")?.trim() ?? "";
  return {
    secretConfigured: secret.length > 0,
    secretLengthValid: secret.length >= CRON_SECRET_MIN_LENGTH,
    bearerProvided: header.length > 0,
    // Exact scheme required by authorizeCronRequest: "Bearer " + non-empty token
    authorizationFormatValid: /^Bearer \S+/.test(header),
  };
}

/**
 * Strict Bearer auth for cron/ops routes.
 * Requires CRON_SECRET in the environment (trimmed, min length).
 * Expected header: Authorization: Bearer <CRON_SECRET>
 */
export function authorizeCronRequest(
  request: Request,
  secretRaw: string | null | undefined = process.env.CRON_SECRET,
): boolean {
  const secret = secretRaw?.trim() ?? "";
  if (!secret || secret.length < CRON_SECRET_MIN_LENGTH) return false;

  const header = request.headers.get("authorization")?.trim() ?? "";
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(header);
  const b = Buffer.from(expected);
  // timingSafeEqual throws if lengths differ — refuse early without leaking which side.
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
