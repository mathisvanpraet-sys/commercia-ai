/**
 * Gate for Auth password-recovery emails (Supabase SMTP).
 *
 * Explicit opt-in everywhere — including Production — so recovery is never
 * enabled before SMTP + Auth redirect URLs are verified by a human.
 * Set AUTH_RECOVERY_SENDS_ENABLED=1|true after the Auth checklist passes.
 */
export type RecoverySendsEnv = {
  VERCEL_ENV?: string | null;
  AUTH_RECOVERY_SENDS_ENABLED?: string | null;
};

export function recoverySendsEnabled(
  env: RecoverySendsEnv = process.env as RecoverySendsEnv,
): boolean {
  void env.VERCEL_ENV; // documented for operators; gate is flag-only by design
  const flag = (env.AUTH_RECOVERY_SENDS_ENABLED ?? "").trim().toLowerCase();
  return flag === "1" || flag === "true";
}
