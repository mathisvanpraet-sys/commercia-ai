import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { publicSupabaseConfig } from "@/lib/supabase/config";

type PendingCookie = {
  name: string;
  value: string;
  options: CookieOptions;
};

/**
 * Client Supabase pour les Route Handlers : les cookies d'auth
 * sont aussi écrits sur la NextResponse (fiable sur Vercel).
 */
export async function createSupabaseRouteClient() {
  const config = publicSupabaseConfig();
  if (!config) return null;

  const jar = await cookies();
  const pending: PendingCookie[] = [];

  const supabase = createServerClient(config.url, config.anonKey, {
    cookies: {
      getAll() {
        return jar.getAll();
      },
      setAll(cookiesToSet) {
        for (const cookie of cookiesToSet) {
          pending.push(cookie);
          try {
            jar.set(cookie.name, cookie.value, cookie.options);
          } catch {
            // La Response portera quand même les Set-Cookie.
          }
        }
      },
    },
  });

  function applyCookies(response: NextResponse) {
    for (const cookie of pending) {
      response.cookies.set(cookie.name, cookie.value, cookie.options);
    }
    return response;
  }

  return { supabase, applyCookies };
}
