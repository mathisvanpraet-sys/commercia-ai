import { timingSafeEqual } from "node:crypto";

/** Minimum length for CRON_SECRET (Preview manual GET / future Production cron). */
export const CRON_SECRET_MIN_LENGTH = 16;

/**
 * Strict Bearer auth for /api/billing/expire-graces.
 * Requires CRON_SECRET in the environment (trimmed, min length).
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
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
