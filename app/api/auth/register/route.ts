import { appOrigin } from "@/lib/site";
import { ensureSupabaseAccount } from "@/lib/supabase/ensure-account";
import { accountFromAuthUser, authErrorMessage } from "@/lib/supabase/session-account";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  const password = typeof body?.password === "string" ? body.password : "";

  if (name.length < 2 || name.length > 80) {
    return NextResponse.json({ error: "Indiquez votre nom." }, { status: 400 });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Indiquez un e-mail valide." }, { status: 400 });
  }
  if (password.length < 8 || password.length > 100) {
    return NextResponse.json({ error: "Le mot de passe doit contenir au moins 8 caractères." }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: "L'inscription est indisponible pour le moment." }, { status: 503 });
  }

  const origin = appOrigin(request);
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { name },
      emailRedirectTo: `${origin}/auth/recuperation?type=signup`,
    },
  });
  if (error || !data.user) {
    const status = error?.code === "user_already_exists" ? 409 : 400;
    return NextResponse.json(
      { error: authErrorMessage(error?.code, error?.message ?? "") },
      { status }
    );
  }

  if (!data.session) {
    return NextResponse.json({
      account: accountFromAuthUser(data.user),
      confirmationRequired: true,
    });
  }

  const loaded = await ensureSupabaseAccount(supabase, data.user);
  if ("error" in loaded) {
    return NextResponse.json({
      account: accountFromAuthUser(data.user),
      confirmationRequired: false,
    });
  }
  return NextResponse.json({
    account: loaded.account,
    confirmationRequired: false,
  });
}
