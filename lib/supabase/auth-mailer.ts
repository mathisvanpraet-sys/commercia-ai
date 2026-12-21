import "server-only";
import { createClient } from "@supabase/supabase-js";
import { publicSupabaseConfig } from "@/lib/supabase/config";

/**
 * Ephemeral anon client for Auth transactional emails (recovery / etc.).
 *
 * Must use `flowType: "implicit"` so signup/recovery links are NOT `token=pkce_…`.
 * PKCE verifiers created during a server `signUp` / `resetPasswordForEmail` call
 * are not available in the user's Gmail browser, so PKCE email links fail at
 * callback with `/connexion?erreur=lien` or `/reinitialiser?erreur=lien`.
 */
export function createAuthMailerClient() {
  const config = publicSupabaseConfig();
  if (!config) return null;
  return createClient(config.url, config.anonKey, {
    auth: {
      flowType: "implicit",
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  });
}

/** True when an Auth verify token is a PKCE challenge (unsafe for email→Gmail). */
export function isPkceEmailVerifyToken(token: string | null | undefined): boolean {
  return typeof token === "string" && token.startsWith("pkce_");
}
