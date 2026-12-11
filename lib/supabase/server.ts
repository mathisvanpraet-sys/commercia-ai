import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { publicSupabaseConfig } from "@/lib/supabase/config";

export async function createSupabaseServerClient() {
  const config = publicSupabaseConfig();
  if (!config) return null;
  const jar = await cookies();
  return createServerClient(config.url, config.anonKey, {
    cookies: {
      getAll() {
        return jar.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const cookie of cookiesToSet) {
            jar.set(cookie.name, cookie.value, cookie.options);
          }
        } catch {
          // Une page déjà affichée ne peut pas réécrire les cookies.
        }
      },
    },
  });
}
