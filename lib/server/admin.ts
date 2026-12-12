/** Server-only admin allowlist. Never use NEXT_PUBLIC_ for these values. */

export const ADMIN_TEST_LIMIT = 500;

function parseAdminUserIds(raw: string | undefined) {
  return new Set(
    (raw ?? "")
      .split(",")
      .map((value) => value.trim().toLowerCase())
      .filter((value) => value.length > 0)
  );
}

/** UUID(s) from ADMIN_USER_IDS (comma-separated). Empty = nobody allowlisted. */
export function adminUserIdsFromEnv() {
  return parseAdminUserIds(process.env.ADMIN_USER_IDS);
}

export function isAdminUserIdAllowlisted(userId: string) {
  const id = userId.trim().toLowerCase();
  if (!id) return false;
  return adminUserIdsFromEnv().has(id);
}

/**
 * Admin only if BOTH:
 * - user id is in server env ADMIN_USER_IDS
 * - profiles.role === 'admin' (set via SQL Editor / service_role, never by member RPC)
 *
 * Defense in depth: apply supabase/harden-admin-allowlist.sql manually so the
 * RPC also requires public.admin_allowlist (same UUID). App checks alone cannot
 * stop a direct PostgREST call if role was set to admin by mistake.
 */
export function isVerifiedAdmin(userId: string, role: string | null | undefined) {
  return role === "admin" && isAdminUserIdAllowlisted(userId);
}
