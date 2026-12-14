import { timingSafeEqual } from "node:crypto";

/** Minimum length for CRON_SECRET (Preview manual GET / future Production cron). */
export const CRON_SECRET_MIN_LENGTH = 16;

/**
 * TEMPORARY Preview diagnostics for expire-graces 401.
 * Logs only booleans / lengths / refuse codes — never secret or header values.
 * Remove after the Preview auth issue is identified.
 */
export function logCronAuthDiagnostics(
  request: Request,
  secretRaw: string | null | undefined = process.env.CRON_SECRET,
): void {
  const secret = secretRaw?.trim() ?? "";
  const header = request.headers.get("authorization")?.trim() ?? "";
  const expectedLen = secret.length > 0 ? "Bearer ".length + secret.length : 0;

  let refuse: string;
  if (!secret) {
    refuse = "env_missing";
  } else if (secret.length < CRON_SECRET_MIN_LENGTH) {
    refuse = "env_short";
  } else if (!header) {
    refuse = "hdr_missing";
  } else if (header.length !== expectedLen) {
    refuse = "len_mismatch";
  } else {
    const a = Buffer.from(header);
    const b = Buffer.from(`Bearer ${secret}`);
    refuse = timingSafeEqual(a, b) ? "ok" : "value_mismatch";
  }

  console.info(
    JSON.stringify({
      scope: "billing.expire_graces.diag",
      temporary: true,
      envPresent: secret.length > 0,
      envLen: secret.length,
      envMinOk: secret.length >= CRON_SECRET_MIN_LENGTH,
      hdrPresent: header.length > 0,
      hdrLen: header.length,
      hdrBearerPrefix: header.startsWith("Bearer "),
      lenMatch: secret.length > 0 && header.length === expectedLen,
      refuse,
      vercelEnv: process.env.VERCEL_ENV ?? null,
      scHdrPresent: request.headers.has("x-vercel-sc-headers"),
      at: new Date().toISOString(),
    }),
  );
}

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
