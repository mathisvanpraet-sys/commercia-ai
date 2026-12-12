/**
 * Legacy file-based accounts (`data/store.json` + cookie commercia_session).
 * Allowed only outside production so production always uses Supabase Auth + RLS.
 * Kept free of `server-only` so `proxy.ts` can import it.
 */
export function localAccountsAllowed() {
  return process.env.NODE_ENV !== "production";
}
