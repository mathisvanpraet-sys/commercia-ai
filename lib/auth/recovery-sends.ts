/**
 * Gate for Auth password-recovery emails (Supabase SMTP).
 *
 * - Production: enabled by default.
 * - Preview / local / development: require AUTH_RECOVERY_SENDS_ENABLED=1|true.
 */
export function recoverySendsEnabled(
  env: {
    VERCEL_ENV?: string | null;
    AUTH_RECOVERY_SENDS_ENABLED?: string | null;
  } = process.env,
): boolean {
  if ((env.VERCEL_ENV ?? "").trim() === "production") return true;
  const flag = (env.AUTH_RECOVERY_SENDS_ENABLED ?? "").trim().toLowerCase();
  return flag === "1" || flag === "true";
}
