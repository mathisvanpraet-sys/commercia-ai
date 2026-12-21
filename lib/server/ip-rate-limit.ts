/**
 * Persistent IP rate limit for unauthenticated / abuse-sensitive routes.
 * Wave B: SHA-256(bucket+IP) is stored in Postgres via claim_ip_rate_limit.
 * In-memory maps are test-only and never the live store.
 */

import { createHash } from "node:crypto";
import { isMissingNamedRpc } from "../sql/missing-rpc.ts";
import { createSupabaseAdminClient } from "./supabase-admin.ts";

export type IpRatePolicy = { limit: number; windowSeconds: number };

export const IP_RATE_POLICIES: Record<string, IpRatePolicy> = {
  "auth:login": { limit: 20, windowSeconds: 600 },
  "auth:register": { limit: 8, windowSeconds: 3600 },
  "auth:forgot": { limit: 5, windowSeconds: 600 },
  "auth:reset": { limit: 10, windowSeconds: 3600 },
  "auth:verification": { limit: 5, windowSeconds: 600 },
  contact: { limit: 5, windowSeconds: 600 },
  feedback: { limit: 8, windowSeconds: 600 },
  "account:delete": { limit: 5, windowSeconds: 3600 },
  "billing:checkout": { limit: 10, windowSeconds: 3600 },
  "billing:portal": { limit: 10, windowSeconds: 3600 },
  "ops:preview-auth-sync-password": { limit: 10, windowSeconds: 3600 },
  "ops:preview-auth-callback-e2e": { limit: 8, windowSeconds: 3600 },
  "ops:preview-stripe-e2e:post": { limit: 60, windowSeconds: 3600 },
  "ops:preview-stripe-prices:get": { limit: 20, windowSeconds: 3600 },
  "ops:preview-stripe-prices:post": { limit: 5, windowSeconds: 3600 },
  "ops:preview-stripe-audit:get": { limit: 30, windowSeconds: 3600 },
  "ops:preview-stripe-audit:post": { limit: 10, windowSeconds: 3600 },
};

export type IpRateClaim = "allow" | "deny" | "unavailable";

type RpcClient = {
  rpc: (
    fn: string,
    args?: Record<string, unknown>,
  ) => PromiseLike<{ data: unknown; error: { message?: string; code?: string } | null }>;
};

type Hit = { count: number; resetAt: number };

const memoryHits = new Map<string, Hit>();
let testClient: RpcClient | null = null;
let testMemoryOnly = false;

export function resolveIpRatePolicy(bucket: string): IpRatePolicy | null {
  return IP_RATE_POLICIES[bucket] ?? null;
}

export function hashIpRateKey(bucket: string, ip: string) {
  return createHash("sha256").update(`${bucket}:${ip}`).digest("hex");
}

export function clientIpFromRequest(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return forwarded;
  const real = request.headers.get("x-real-ip")?.trim();
  if (real) return real;
  return "unknown";
}

/** Test helper: in-memory burst logic only. Live routes must not call this. */
export function claimMemoryIpRateLimit(key: string, limit: number, windowSeconds: number): boolean {
  const now = Date.now();
  const windowMs = Math.max(1, windowSeconds) * 1000;
  const safeKey = key.slice(0, 200);
  const current = memoryHits.get(safeKey);
  if (!current || current.resetAt <= now) {
    memoryHits.set(safeKey, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (current.count >= limit) return false;
  current.count += 1;
  return true;
}

export function resetIpRateLimits() {
  memoryHits.clear();
  testClient = null;
  testMemoryOnly = false;
}

export function setIpRateLimitClientForTests(client: RpcClient | null) {
  testClient = client;
}

export function setIpRateLimitMemoryForTests(enabled: boolean) {
  testMemoryOnly = enabled;
}

function liveClient(): RpcClient | null {
  if (testClient) return testClient;
  return createSupabaseAdminClient();
}

export async function claimPersistentIpRateLimit(bucket: string, ip: string): Promise<IpRateClaim> {
  const policy = resolveIpRatePolicy(bucket);
  if (!policy) return "deny";

  if (testMemoryOnly) {
    return claimMemoryIpRateLimit(`${bucket}:${ip}`, policy.limit, policy.windowSeconds)
      ? "allow"
      : "deny";
  }

  const client = liveClient();
  if (!client) return "unavailable";

  const keyHash = hashIpRateKey(bucket, ip);
  const { data, error } = await client.rpc("claim_ip_rate_limit", {
    p_key_hash: keyHash,
    p_bucket: bucket,
  });
  if (error) {
    if (isMissingNamedRpc(error, "claim_ip_rate_limit")) {
      console.error(
        JSON.stringify({
          scope: "ip_rate_limit",
          event: "persistent_rpc_missing",
          rpc: "claim_ip_rate_limit",
        }),
      );
      return "unavailable";
    }
    console.error(
      JSON.stringify({
        scope: "ip_rate_limit",
        event: "rpc_error",
        code: error.code ?? null,
      }),
    );
    return "unavailable";
  }
  return data === true ? "allow" : "deny";
}

/**
 * Live claim. Returns false when denied or when the persistent store is unavailable.
 * Prefer enforceIpRateLimit in route handlers so 429 and 503 stay distinct.
 */
export async function claimIpRateLimit(bucket: string, ip: string): Promise<boolean> {
  return (await claimPersistentIpRateLimit(bucket, ip)) === "allow";
}
