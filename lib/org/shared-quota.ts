/**
 * Pure shared-quota debit model (mirrors SQL FOR UPDATE semantics).
 * Used by unit/concurrency tests — not a substitute for Preview SQL.
 */

export type QuotaBucket = {
  used: number;
  limit: number;
};

export type DebitResult =
  | { ok: true; used: number; limit: number; remaining: number }
  | { ok: false; reason: "exhausted" | "invalid" };

/** Atomic-style debit against an in-memory bucket (single-threaded simulation). */
export function debitOnce(bucket: QuotaBucket, amount = 1): DebitResult {
  if (amount <= 0 || !Number.isFinite(amount)) return { ok: false, reason: "invalid" };
  if (bucket.used + amount > bucket.limit) return { ok: false, reason: "exhausted" };
  bucket.used += amount;
  return {
    ok: true,
    used: bucket.used,
    limit: bucket.limit,
    remaining: bucket.limit - bucket.used,
  };
}

/**
 * Simulate concurrent debit attempts with a mutex queue (like FOR UPDATE).
 * Only successful generation paths should call debit — failures skip it.
 */
export async function concurrentDebits(
  bucket: QuotaBucket,
  attempts: Array<{ succeed: boolean; amount?: number }>,
): Promise<{ accepted: number; rejected: number; finalUsed: number }> {
  let lock: Promise<void> = Promise.resolve();
  let accepted = 0;
  let rejected = 0;

  await Promise.all(
    attempts.map((attempt) => {
      const run = async () => {
        if (!attempt.succeed) return;
        const result = debitOnce(bucket, attempt.amount ?? 1);
        if (result.ok) accepted += 1;
        else rejected += 1;
      };
      const next = lock.then(run, run);
      lock = next.then(
        () => undefined,
        () => undefined,
      );
      return next;
    }),
  );

  return { accepted, rejected, finalUsed: bucket.used };
}
