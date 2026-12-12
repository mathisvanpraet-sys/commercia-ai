export type SupabasePublicConfig = {
  url: string;
  anonKey: string;
};

/** Known production project URL (documentation / ops). Not the sole acceptance check. */
export const supabaseProjectUrl = "https://syptbvgoahwbhxqotmdr.supabase.co";

export function isValidSupabaseHttpsUrl(url: string) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    if (parsed.pathname !== "/" && parsed.pathname !== "") return false;
    if (parsed.search || parsed.hash) return false;
    const host = parsed.hostname.toLowerCase();
    return host.endsWith(".supabase.co") && host !== "supabase.co";
  } catch {
    return false;
  }
}

export function publicSupabaseConfig(): SupabasePublicConfig | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/, "");
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey) return null;
  if (!isValidSupabaseHttpsUrl(url)) return null;
  if (anonKey.length < 20) return null;
  return { url, anonKey };
}

export function usesLocalAccounts() {
  return publicSupabaseConfig() === null;
}
