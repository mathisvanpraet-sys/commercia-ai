import { createClient } from "@supabase/supabase-js";
import { supabaseProjectUrl } from "@/lib/supabase/config";

export function createSupabaseAdminClient() {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/$/, "");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceKey || url !== supabaseProjectUrl) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
