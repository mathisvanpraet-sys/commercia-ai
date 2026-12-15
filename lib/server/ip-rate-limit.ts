/**
 * Lightweight in-process IP rate limit for unauthenticated routes (contact).
 * Not a substitute for edge WAF — Preview/abuse baseline only.
 */

type Hit = { count: number; resetAt: number };

const hits = new Map<string, Hit>();

export function claimIpRateLimit(
  key: string,
  limit: number,
  windowSeconds: number,
): boolean {
  const now = Date.now();
  const windowMs = Math.max(1, windowSeconds) * 1000;
  const safeKey = key.slice(0, 200);
  const current = hits.get(safeKey);
  if (!current || current.resetAt <= now) {
    hits.set(safeKey, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (current.count >= limit) return false;
  current.count += 1;
  return true;
}

export function clientIpFromRequest(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return forwarded;
  const real = request.headers.get("x-real-ip")?.trim();
  if (real) return real;
  return "unknown";
}

/** Test helper */
export function resetIpRateLimits() {
  hits.clear();
}
