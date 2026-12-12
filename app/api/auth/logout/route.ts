import { clearSession } from "@/lib/server/session";
import { createSupabaseRouteClient } from "@/lib/supabase/route";
import { NextResponse } from "next/server";

export async function POST() {
  const route = await createSupabaseRouteClient();
  if (route) {
    await route.supabase.auth.signOut();
  }
  await clearSession();
  const response = NextResponse.json({ ok: true });
  return route ? route.applyCookies(response) : response;
}
