import { ensureSupabaseAccount } from "@/lib/supabase/ensure-account";
import { authErrorMessage } from "@/lib/supabase/session-account";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: "La connexion est indisponible pour le moment." }, { status: 503 });
  }

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) {
    return NextResponse.json(
      { error: authErrorMessage(error?.code, error?.message ?? "") },
      { status: 401 }
    );
  }

  const loaded = await ensureSupabaseAccount(supabase, data.user);
  if ("error" in loaded) {
    return NextResponse.json({ error: loaded.error }, { status: loaded.status });
  }
  return NextResponse.json({ account: loaded.account });
}
