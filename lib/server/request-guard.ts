import type { SupabaseClient } from "@supabase/supabase-js";
import { isMissingNamedRpc } from "../sql/missing-rpc.ts";
import {
  effectiveRateLimitArgs,
  PLV_BACKGROUND_EVENT,
  PLV_BACKGROUND_LIMIT,
  PLV_BACKGROUND_WINDOW_SECONDS,
  resolveCostEventWindowSeconds,
} from "./request-guard-policy.ts";

export {
  PLV_BACKGROUND_EVENT,
  PLV_BACKGROUND_LIMIT,
  PLV_BACKGROUND_WINDOW_SECONDS,
  resolveRateLimitPolicy,
  effectiveRateLimitArgs,
  resolveCostEventWindowSeconds,
} from "./request-guard-policy.ts";

export type IdempotencyState = "new" | "in_progress" | "done";

export type IdempotencyBeginResult =
  | { state: "new" }
  | { state: "in_progress" }
  | { state: "done"; responseStatus: number; responseBody: Record<string, unknown> };

export type RequestGuard = {
  claimRateLimit(bucket: string, limit: number, windowSeconds: number): Promise<boolean>;
  acquireLock(lockKey: string, ttlSeconds?: number): Promise<boolean>;
  releaseLock(lockKey: string): Promise<void>;
  beginIdempotent(
    idemKey: string,
    operation: string,
    ttlSeconds?: number,
  ): Promise<IdempotencyBeginResult>;
  completeIdempotent(
    idemKey: string,
    responseStatus: number,
    responseBody?: Record<string, unknown>,
  ): Promise<void>;
  failIdempotent(idemKey: string): Promise<void>;
  countCostEvents(eventType: string, windowSeconds: number): Promise<number>;
  recordCostEvent(eventType: string): Promise<void>;
};

type MemoryRate = { windowStartedAt: number; count: number };
type MemoryIdem = {
  operation: string;
  status: "in_progress" | "done" | "failed";
  responseStatus?: number;
  responseBody?: Record<string, unknown>;
  expiresAt: number;
};

const memoryRates = new Map<string, MemoryRate>();
const memoryLocks = new Map<string, number>();
const memoryIdem = new Map<string, MemoryIdem>();
const memoryEvents = new Map<string, number[]>();
/** Per-key mutex chains to simulate advisory xact lock serialization in-process. */
const memoryLockChains = new Map<string, Promise<void>>();

let supabaseRpcAvailable: boolean | null = null;

function nowMs(clock?: () => number) {
  return clock ? clock() : Date.now();
}

export const REQUEST_GUARD_UNAVAILABLE = "request_guard_unavailable";

export function isRequestGuardUnavailable(error: unknown) {
  return error instanceof Error && error.message === REQUEST_GUARD_UNAVAILABLE;
}

function isMissingRpc(
  error: { message?: string; code?: string } | null | undefined,
  rpcName: string,
) {
  return isMissingNamedRpc(error, rpcName);
}

async function withMemoryKeyLock<T>(key: string, fn: () => T | Promise<T>): Promise<T> {
  const previous = memoryLockChains.get(key) ?? Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  memoryLockChains.set(
    key,
    previous.then(() => gate).catch(() => gate),
  );
  await previous.catch(() => undefined);
  try {
    return await fn();
  } finally {
    release();
  }
}

export function createMemoryRequestGuard(options?: {
  clock?: () => number;
  /** Isolates in-process maps per user without altering allowlist bucket names. */
  keyPrefix?: string;
}): RequestGuard {
  const clock = options?.clock;
  const prefix = options?.keyPrefix ? `${options.keyPrefix}::` : "";
  const storeKey = (kind: string, name: string) => `${prefix}${kind}:${name}`;

  return {
    async claimRateLimit(bucket, clientLimit, clientWindowSeconds) {
      const policy = effectiveRateLimitArgs(bucket, clientLimit, clientWindowSeconds);
      if (!policy) return false;

      const key = storeKey("rate", bucket);
      const now = nowMs(clock);
      const windowMs = policy.windowSeconds * 1000;
      const current = memoryRates.get(key);
      if (!current || now - current.windowStartedAt >= windowMs) {
        memoryRates.set(key, { windowStartedAt: now, count: 1 });
        return true;
      }
      if (current.count >= policy.limit) return false;
      current.count += 1;
      memoryRates.set(key, current);
      return true;
    },

    async acquireLock(lockKey, ttlSeconds = 180) {
      const chainKey = storeKey("lockchain", lockKey);
      return withMemoryKeyLock(chainKey, () => {
        const key = storeKey("lock", lockKey);
        const now = nowMs(clock);
        const expires = memoryLocks.get(key);
        if (expires && expires > now) return false;
        memoryLocks.set(key, now + Math.max(5, ttlSeconds) * 1000);
        return true;
      });
    },

    async releaseLock(lockKey) {
      const chainKey = storeKey("lockchain", lockKey);
      await withMemoryKeyLock(chainKey, () => {
        memoryLocks.delete(storeKey("lock", lockKey));
      });
    },

    async beginIdempotent(idemKey, operation, ttlSeconds = 600) {
      const chainKey = storeKey("idemchain", idemKey);
      return withMemoryKeyLock(chainKey, () => {
        const key = storeKey("idem", idemKey);
        const now = nowMs(clock);
        const existing = memoryIdem.get(key);
        if (existing) {
          if (existing.expiresAt <= now || existing.status === "failed") {
            memoryIdem.set(key, {
              operation,
              status: "in_progress",
              expiresAt: now + Math.max(30, ttlSeconds) * 1000,
            });
            return { state: "new" as const };
          }
          if (existing.operation !== operation) {
            throw new Error("idempotency key reused for different operation");
          }
          if (existing.status === "in_progress") return { state: "in_progress" as const };
          if (existing.status === "done") {
            return {
              state: "done" as const,
              responseStatus: existing.responseStatus ?? 200,
              responseBody: existing.responseBody ?? {},
            };
          }
        }
        memoryIdem.set(key, {
          operation,
          status: "in_progress",
          expiresAt: now + Math.max(30, ttlSeconds) * 1000,
        });
        return { state: "new" as const };
      });
    },

    async completeIdempotent(idemKey, responseStatus, responseBody = {}) {
      const key = storeKey("idem", idemKey);
      const existing = memoryIdem.get(key);
      if (!existing || existing.status !== "in_progress") return;
      existing.status = "done";
      existing.responseStatus = responseStatus;
      existing.responseBody = responseBody;
      memoryIdem.set(key, existing);
    },

    async failIdempotent(idemKey) {
      const key = storeKey("idem", idemKey);
      const existing = memoryIdem.get(key);
      if (!existing || existing.status !== "in_progress") return;
      existing.status = "failed";
      existing.responseStatus = undefined;
      existing.responseBody = undefined;
      memoryIdem.set(key, existing);
    },

    async countCostEvents(eventType, _clientWindowSeconds) {
      const windowSeconds = resolveCostEventWindowSeconds(eventType);
      if (windowSeconds == null) {
        throw new Error("invalid event type");
      }
      const key = storeKey("evt", eventType.trim());
      const now = nowMs(clock);
      const windowMs = windowSeconds * 1000;
      const recent = (memoryEvents.get(key) ?? []).filter((t) => now - t < windowMs);
      memoryEvents.set(key, recent);
      return recent.length;
    },

    async recordCostEvent(eventType) {
      if (resolveCostEventWindowSeconds(eventType) == null) {
        throw new Error("invalid event type");
      }
      const key = storeKey("evt", eventType.trim());
      const now = nowMs(clock);
      const recent = memoryEvents.get(key) ?? [];
      recent.push(now);
      memoryEvents.set(key, recent);
    },
  };
}

/** Test helper: wipe in-process memory stores. */
export function resetMemoryRequestGuards() {
  memoryRates.clear();
  memoryLocks.clear();
  memoryIdem.clear();
  memoryEvents.clear();
  memoryLockChains.clear();
  supabaseRpcAvailable = null;
}

function parseIdemBegin(data: unknown): IdempotencyBeginResult {
  if (!data || typeof data !== "object") return { state: "new" };
  const row = data as {
    state?: string;
    response_status?: number;
    response_body?: Record<string, unknown>;
  };
  if (row.state === "in_progress") return { state: "in_progress" };
  if (row.state === "done") {
    return {
      state: "done",
      responseStatus: typeof row.response_status === "number" ? row.response_status : 200,
      responseBody:
        row.response_body && typeof row.response_body === "object" ? row.response_body : {},
    };
  }
  return { state: "new" };
}

export function createSupabaseRequestGuard(
  supabase: SupabaseClient,
  userId: string,
): RequestGuard {
  void userId;

  async function callPersistent<T>(
    rpcName: string,
    run: () => Promise<{ data: T | null; error: { message?: string; code?: string } | null }>,
  ): Promise<T> {
    if (supabaseRpcAvailable === false) {
      throw new Error(REQUEST_GUARD_UNAVAILABLE);
    }
    const { data, error } = await run();
    if (!error) {
      supabaseRpcAvailable = true;
      return data as T;
    }
    if (isMissingRpc(error, rpcName)) {
      supabaseRpcAvailable = false;
      console.error(
        JSON.stringify({
          scope: "request_guard",
          event: "rpc_missing_fail_closed",
          rpc: rpcName,
        }),
      );
      throw new Error(REQUEST_GUARD_UNAVAILABLE);
    }
    console.error(
      JSON.stringify({
        scope: "request_guard",
        event: "rpc_error",
        rpc: rpcName,
        code: error.code ?? null,
        message: (error.message ?? "").slice(0, 160),
      }),
    );
    throw new Error(`request_guard_rpc_failed:${rpcName}`);
  }

  return {
    async claimRateLimit(bucket, limit, windowSeconds) {
      // Pre-check allowlist locally so unknown buckets never hit OpenAI paths.
      if (!effectiveRateLimitArgs(bucket, limit, windowSeconds)) return false;
      return callPersistent("claim_rate_limit", async () =>
        supabase.rpc("claim_rate_limit", {
          p_bucket: bucket,
          p_limit: limit,
          p_window_seconds: windowSeconds,
        }),
      );
    },

    async acquireLock(lockKey, ttlSeconds = 180) {
      return callPersistent("acquire_operation_lock", async () =>
        supabase.rpc("acquire_operation_lock", {
          p_lock_key: lockKey,
          p_ttl_seconds: ttlSeconds,
        }),
      );
    },

    async releaseLock(lockKey) {
      await callPersistent("release_operation_lock", async () => {
        const result = await supabase.rpc("release_operation_lock", {
          p_lock_key: lockKey,
        });
        return { data: true as const, error: result.error };
      });
    },

    async beginIdempotent(idemKey, operation, ttlSeconds = 600) {
      return callPersistent("begin_idempotent_operation", async () => {
        const result = await supabase.rpc("begin_idempotent_operation", {
          p_idem_key: idemKey,
          p_operation: operation,
          p_ttl_seconds: ttlSeconds,
        });
        return { data: parseIdemBegin(result.data), error: result.error };
      });
    },

    async completeIdempotent(idemKey, responseStatus, responseBody = {}) {
      await callPersistent("complete_idempotent_operation", async () => {
        const result = await supabase.rpc("complete_idempotent_operation", {
          p_idem_key: idemKey,
          p_response_status: responseStatus,
          p_response_body: responseBody,
        });
        return { data: true as const, error: result.error };
      });
    },

    async failIdempotent(idemKey) {
      await callPersistent("fail_idempotent_operation", async () => {
        const result = await supabase.rpc("fail_idempotent_operation", {
          p_idem_key: idemKey,
        });
        return { data: true as const, error: result.error };
      });
    },

    async countCostEvents(eventType, windowSeconds) {
      if (resolveCostEventWindowSeconds(eventType) == null) {
        throw new Error("invalid event type");
      }
      const value = await callPersistent("count_cost_events", async () =>
        supabase.rpc("count_cost_events", {
          p_event_type: eventType,
          p_window_seconds: windowSeconds,
        }),
      );
      return typeof value === "number" ? value : Number(value) || 0;
    },

    async recordCostEvent(eventType) {
      if (resolveCostEventWindowSeconds(eventType) == null) {
        throw new Error("invalid event type");
      }
      await callPersistent("record_cost_event", async () => {
        const result = await supabase.rpc("record_cost_event", {
          p_event_type: eventType,
        });
        return { data: true as const, error: result.error };
      });
    },
  };
}

export function createRequestGuard(input: {
  userId: string;
  supabase?: SupabaseClient | null;
}): RequestGuard {
  if (input.supabase) {
    return createSupabaseRequestGuard(input.supabase, input.userId);
  }
  return createMemoryRequestGuard({ keyPrefix: input.userId });
}

export function readIdempotencyKey(request: Request): string | null {
  const raw = request.headers.get("idempotency-key")?.trim() ?? "";
  if (raw.length < 8 || raw.length > 128) return null;
  if (!/^[A-Za-z0-9._:-]+$/.test(raw)) return null;
  return raw;
}

export async function assertPlvBackgroundAllowed(guard: RequestGuard) {
  const used = await guard.countCostEvents(
    PLV_BACKGROUND_EVENT,
    PLV_BACKGROUND_WINDOW_SECONDS,
  );
  if (used >= PLV_BACKGROUND_LIMIT) {
    return {
      ok: false as const,
      error: `Limite de ${PLV_BACKGROUND_LIMIT} fonds PLV par heure atteinte. Patientez avant de régénérer (aucun crédit image n'est débité pour les fonds).`,
    };
  }
  return { ok: true as const, used };
}
