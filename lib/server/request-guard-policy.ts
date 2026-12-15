/**
 * Mirrors supabase/add-api-request-guards.sql allowlists.
 * Client-supplied numeric limits must never override these ceilings.
 */

export const PLV_BACKGROUND_EVENT = "plv_background";
export const PLV_BACKGROUND_LIMIT = 5;
export const PLV_BACKGROUND_WINDOW_SECONDS = 3600;

export type RateLimitPolicy = {
  limit: number;
  windowSeconds: number;
};

/** SQL-equivalent allowlist for claim_rate_limit buckets. */
export function resolveRateLimitPolicy(bucket: string): RateLimitPolicy | null {
  const v = bucket.trim();
  if (!v || v.length > 120) return null;

  // Video uses generate:/image: prefix so existing SQL allowlist accepts it.
  if (v === "generate:videos" || v === "image:videos") {
    return { limit: 6, windowSeconds: 60 };
  }
  if (/^(generate|image):[a-z0-9_-]{1,40}$/.test(v)) {
    return { limit: 8, windowSeconds: 60 };
  }
  if (v === "plv:background" || v === "plv:save") {
    return { limit: 8, windowSeconds: 60 };
  }
  if (v === "avis:generate") return { limit: 8, windowSeconds: 60 };
  if (v === "calendrier:generate") return { limit: 6, windowSeconds: 60 };
  if (v === "avis:assist") return { limit: 20, windowSeconds: 60 };
  if (v === "calendrier:assist") return { limit: 12, windowSeconds: 60 };
  if (v === "plv:assist") return { limit: 12, windowSeconds: 60 };
  // Uses existing SQL regex ^(generate|image):… — no SQL migration required.
  if (v === "generate:videos" || v === "image:videos") {
    return { limit: 6, windowSeconds: 60 };
  }
  return null;
}

/** SQL-equivalent allowlist for cost events (window fixed server-side). */
export function resolveCostEventWindowSeconds(eventType: string): number | null {
  if (eventType.trim() === PLV_BACKGROUND_EVENT) return PLV_BACKGROUND_WINDOW_SECONDS;
  return null;
}

/** Simulate SQL ignoring client-supplied limit/window overrides. */
export function effectiveRateLimitArgs(
  bucket: string,
  _clientLimit: number,
  _clientWindowSeconds: number,
): RateLimitPolicy | null {
  return resolveRateLimitPolicy(bucket);
}
