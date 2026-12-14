import { createClient } from "@supabase/supabase-js";
import { isValidSupabaseHttpsUrl } from "../supabase/config.ts";

/**
 * Server-only Supabase client with the service role (bypasses RLS).
 * Prefer SUPABASE_URL; fall back to NEXT_PUBLIC_SUPABASE_URL so Preview
 * stays on the same project as the browser session.
 */
export function createSupabaseAdminClient() {
  const url = (
    process.env.SUPABASE_URL?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    ""
  ).replace(/\/$/, "");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceKey) return null;
  if (!isValidSupabaseHttpsUrl(url)) return null;
  if (serviceKey.length < 20) return null;

  const publicUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/, "") || "";
  if (publicUrl && publicUrl !== url) {
    console.error(
      JSON.stringify({
        scope: "supabase.admin",
        event: "url_mismatch",
        // lengths only — never log full URLs with tokens
        serverHostLen: url.length,
        publicHostLen: publicUrl.length,
        hostsEqual: false,
      }),
    );
  }

  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
