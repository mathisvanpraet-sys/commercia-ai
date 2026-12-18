import { claimIpRateLimit, clientIpFromRequest } from "@/lib/server/ip-rate-limit";
import { withPreviewSimulation } from "@/lib/server/preview-account";
import { ensureSupabaseAccount } from "@/lib/supabase/ensure-account";
import { createSupabaseRouteClient } from "@/lib/supabase/route";
import { authErrorMessage } from "@/lib/supabase/session-account";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const ip = clientIpFromRequest(request);
  if (!claimIpRateLimit(`auth:login:${ip}`, 20, 600)) {
    return NextResponse.json(
      { error: "Trop de tentatives de connexion. Réessayez dans quelques minutes." },
      { status: 429 },
    );
  }

  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  const password = typeof body?.password === "string" ? body.password : "";

  if (!email || !password) {
    return NextResponse.json({ error: "Indiquez votre e-mail et votre mot de passe." }, { status: 400 });
  }

  const route = await createSupabaseRouteClient();
  if (!route) {
    return NextResponse.json({ error: "La connexion est indisponible pour le moment." }, { status: 503 });
  }

  const { data, error } = await route.supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user || !data.session) {
    return route.applyCookies(
      NextResponse.json(
        { error: authErrorMessage(error?.code, error?.message ?? "") },
        { status: 401 }
      )
    );
  }

  const loaded = await ensureSupabaseAccount(route.supabase, data.user);
  if ("error" in loaded) {
    // Session Auth OK mais profil illisible : on ne prétend pas que tout va bien.
    await route.supabase.auth.signOut();
    return route.applyCookies(
      NextResponse.json({ error: loaded.error }, { status: loaded.status })
    );
  }

  return route.applyCookies(NextResponse.json({ account: withPreviewSimulation(loaded.account) }));
}
