import type { SupabaseClient } from "@supabase/supabase-js";

export const PLV_BACKGROUND_EVENT = "plv_background";
export const PLV_BACKGROUND_LIMIT = 5;
export const PLV_BACKGROUND_WINDOW_SECONDS = 3600;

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

let supabaseRpcAvailable: boolean | null = null;

function nowMs(clock?: () => number) {
  return clock ? clock() : Date.now();
}

function isMissingRpc(error: { message?: string; code?: string } | null | undefined) {
  const code = (error?.code ?? "").toLowerCase();
  const text = (error?.message ?? "").toLowerCase();
  return (
    code === "pgrst202" ||
    text.includes("could not find the function") ||
    text.includes("schema cache")
  );
}

export function createMemoryRequestGuard(options?: { clock?: () => number }): RequestGuard {
  const clock = options?.clock;

  return {
    async claimRateLimit(bucket, limit, windowSeconds) {
      const key = `rate:${bucket}`;
      const now = nowMs(clock);
      const windowMs = Math.max(1, windowSeconds) * 1000;
      const lim = Math.max(1, limit);
      const current = memoryRates.get(key);
      if (!current || now - current.windowStartedAt >= windowMs) {
        memoryRates.set(key, { windowStartedAt: now, count: 1 });
        return true;
      }
      if (current.count >= lim) return false;
      current.count += 1;
      memoryRates.set(key, current);
      return true;
    },

    async acquireLock(lockKey, ttlSeconds = 180) {
      const key = `lock:${lockKey}`;
      const now = nowMs(clock);
      const expires = memoryLocks.get(key);
      if (expires && expires > now) return false;
      memoryLocks.set(key, now + Math.max(5, ttlSeconds) * 1000);
      return true;
    },

    async releaseLock(lockKey) {
      memoryLocks.delete(`lock:${lockKey}`);
    },

    async beginIdempotent(idemKey, operation, ttlSeconds = 600) {
      const key = `idem:${idemKey}`;
      const now = nowMs(clock);
      const existing = memoryIdem.get(key);
      if (existing) {
        if (existing.expiresAt <= now || existing.status === "failed") {
          memoryIdem.set(key, {
            operation,
            status: "in_progress",
            expiresAt: now + Math.max(30, ttlSeconds) * 1000,
          });
          return { state: "new" };
        }
        if (existing.operation !== operation) {
          throw new Error("idempotency key reused for different operation");
        }
        if (existing.status === "in_progress") return { state: "in_progress" };
        if (existing.status === "done") {
          return {
            state: "done",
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
      return { state: "new" };
    },

    async completeIdempotent(idemKey, responseStatus, responseBody = {}) {
      const key = `idem:${idemKey}`;
      const existing = memoryIdem.get(key);
      if (!existing || existing.status !== "in_progress") return;
      existing.status = "done";
      existing.responseStatus = responseStatus;
      existing.responseBody = responseBody;
      memoryIdem.set(key, existing);
    },

    async failIdempotent(idemKey) {
      const key = `idem:${idemKey}`;
      const existing = memoryIdem.get(key);
      if (!existing || existing.status !== "in_progress") return;
      existing.status = "failed";
      existing.responseStatus = undefined;
      existing.responseBody = undefined;
      memoryIdem.set(key, existing);
    },

    async countCostEvents(eventType, windowSeconds) {
      const key = `evt:${eventType}`;
      const now = nowMs(clock);
      const windowMs = Math.max(1, windowSeconds) * 1000;
      const recent = (memoryEvents.get(key) ?? []).filter((t) => now - t < windowMs);
      memoryEvents.set(key, recent);
      return recent.length;
    },

    async recordCostEvent(eventType) {
      const key = `evt:${eventType}`;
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
  const memory = createMemoryRequestGuard();
  // Scope memory fallback keys by user to avoid cross-user bleed in one process.
  const scoped = (name: string) => `${userId}:${name}`;

  async function withFallback<T>(
    rpcName: string,
    run: () => Promise<{ data: T | null; error: { message?: string; code?: string } | null }>,
    fallback: () => Promise<T>,
  ): Promise<T> {
    if (supabaseRpcAvailable === false) return fallback();
    const { data, error } = await run();
    if (!error) {
      supabaseRpcAvailable = true;
      return data as T;
    }
    if (isMissingRpc(error)) {
      supabaseRpcAvailable = false;
      console.warn(
        JSON.stringify({
          scope: "request_guard",
          event: "rpc_missing_fallback_memory",
          rpc: rpcName,
        }),
      );
      return fallback();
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
    // Fail closed for rate/lock when RPC errors unexpectedly after being available.
    throw new Error(`request_guard_rpc_failed:${rpcName}`);
  }

  return {
    async claimRateLimit(bucket, limit, windowSeconds) {
      return withFallback(
        "claim_rate_limit",
        async () =>
          supabase.rpc("claim_rate_limit", {
            p_bucket: bucket,
            p_limit: limit,
            p_window_seconds: windowSeconds,
          }),
        () => memory.claimRateLimit(scoped(bucket), limit, windowSeconds),
      );
    },

    async acquireLock(lockKey, ttlSeconds = 180) {
      return withFallback(
        "acquire_operation_lock",
        async () =>
          supabase.rpc("acquire_operation_lock", {
            p_lock_key: lockKey,
            p_ttl_seconds: ttlSeconds,
          }),
        () => memory.acquireLock(scoped(lockKey), ttlSeconds),
      );
    },

    async releaseLock(lockKey) {
      try {
        await withFallback(
          "release_operation_lock",
          async () => {
            const result = await supabase.rpc("release_operation_lock", {
              p_lock_key: lockKey,
            });
            return { data: true as const, error: result.error };
          },
          async () => {
            await memory.releaseLock(scoped(lockKey));
            return true;
          },
        );
      } catch {
        await memory.releaseLock(scoped(lockKey));
      }
    },

    async beginIdempotent(idemKey, operation, ttlSeconds = 600) {
      return withFallback(
        "begin_idempotent_operation",
        async () => {
          const result = await supabase.rpc("begin_idempotent_operation", {
            p_idem_key: idemKey,
            p_operation: operation,
            p_ttl_seconds: ttlSeconds,
          });
          return { data: parseIdemBegin(result.data), error: result.error };
        },
        () => memory.beginIdempotent(scoped(idemKey), operation, ttlSeconds),
      );
    },

    async completeIdempotent(idemKey, responseStatus, responseBody = {}) {
      await withFallback(
        "complete_idempotent_operation",
        async () => {
          const result = await supabase.rpc("complete_idempotent_operation", {
            p_idem_key: idemKey,
            p_response_status: responseStatus,
            p_response_body: responseBody,
          });
          return { data: true as const, error: result.error };
        },
        async () => {
          await memory.completeIdempotent(scoped(idemKey), responseStatus, responseBody);
          return true;
        },
      );
    },

    async failIdempotent(idemKey) {
      await withFallback(
        "fail_idempotent_operation",
        async () => {
          const result = await supabase.rpc("fail_idempotent_operation", {
            p_idem_key: idemKey,
          });
          return { data: true as const, error: result.error };
        },
        async () => {
          await memory.failIdempotent(scoped(idemKey));
          return true;
        },
      );
    },

    async countCostEvents(eventType, windowSeconds) {
      return withFallback(
        "count_cost_events",
        async () =>
          supabase.rpc("count_cost_events", {
            p_event_type: eventType,
            p_window_seconds: windowSeconds,
          }),
        () => memory.countCostEvents(scoped(eventType), windowSeconds),
      ).then((value) => (typeof value === "number" ? value : Number(value) || 0));
    },

    async recordCostEvent(eventType) {
      await withFallback(
        "record_cost_event",
        async () => {
          const result = await supabase.rpc("record_cost_event", {
            p_event_type: eventType,
          });
          return { data: true as const, error: result.error };
        },
        async () => {
          await memory.recordCostEvent(scoped(eventType));
          return true;
        },
      );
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
  const memory = createMemoryRequestGuard();
  const scoped = (name: string) => `${input.userId}:${name}`;
  return {
    claimRateLimit: (bucket, limit, windowSeconds) =>
      memory.claimRateLimit(scoped(bucket), limit, windowSeconds),
    acquireLock: (lockKey, ttlSeconds) => memory.acquireLock(scoped(lockKey), ttlSeconds),
    releaseLock: (lockKey) => memory.releaseLock(scoped(lockKey)),
    beginIdempotent: (idemKey, operation, ttlSeconds) =>
      memory.beginIdempotent(scoped(idemKey), operation, ttlSeconds),
    completeIdempotent: (idemKey, responseStatus, responseBody) =>
      memory.completeIdempotent(scoped(idemKey), responseStatus, responseBody),
    failIdempotent: (idemKey) => memory.failIdempotent(scoped(idemKey)),
    countCostEvents: (eventType, windowSeconds) =>
      memory.countCostEvents(scoped(eventType), windowSeconds),
    recordCostEvent: (eventType) => memory.recordCostEvent(scoped(eventType)),
  };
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
