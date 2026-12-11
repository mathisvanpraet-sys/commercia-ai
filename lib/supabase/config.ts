export const supabaseProjectUrl = "https://syptbvgoahwbhxqotmdr.supabase.co";

export type SupabasePublicConfig = {
  url: string;
  anonKey: string;
};

export function publicSupabaseConfig(): SupabasePublicConfig | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/, "");
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey || url !== supabaseProjectUrl) return null;
  return { url, anonKey };
}

export function usesLocalAccounts() {
  return publicSupabaseConfig() === null;
}
