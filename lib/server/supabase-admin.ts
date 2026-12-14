import { createClient } from "@supabase/supabase-js";
import { auditSupabaseEnv } from "../ops/supabase-env-audit.ts";
import { resolveAdminSupabaseUrl } from "../ops/supabase-admin-resolve.ts";

/**
 * Server-only Supabase client with the service role (bypasses RLS).
 *
 * Fail-closed:
 * - Host mismatch between SUPABASE_URL and NEXT_PUBLIC_SUPABASE_URL → null
 * - Preview deploy must target known Preview host
 * - Production deploy must target known Production host
 * - Logs hosts / reasons only — never keys
 */
export function createSupabaseAdminClient() {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!serviceKey || serviceKey.length < 20) return null;

  const resolution = resolveAdminSupabaseUrl();
  if (!resolution.ok) {
    console.error(
      JSON.stringify({
        scope: "supabase.admin",
        event: "admin_client_blocked",
        reason: resolution.reason,
        deployEnv: resolution.deployEnv,
        source: resolution.source,
      }),
    );
    return null;
  }

  return createClient(resolution.url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Safe JSON snapshot for Preview diagnostics (no secrets). */
export function supabaseAdminEnvSnapshot() {
  return auditSupabaseEnv();
}
