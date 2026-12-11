import { clearSession } from "@/lib/server/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export async function POST() {
  const supabase = await createSupabaseServerClient();
  await supabase?.auth.signOut();
  await clearSession();
  return NextResponse.json({ ok: true });
}
