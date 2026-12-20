import { authSignupRedirectTo } from "@/lib/auth/redirects";
import { claimIpRateLimit, clientIpFromRequest } from "@/lib/server/ip-rate-limit";
import { withPreviewSimulation } from "@/lib/server/preview-account";
import { appOrigin } from "@/lib/site";
import { createAuthMailerClient } from "@/lib/supabase/auth-mailer";
import { ensureSupabaseAccount } from "@/lib/supabase/ensure-account";
import { createSupabaseRouteClient } from "@/lib/supabase/route";
import { accountFromAuthUser, authErrorMessage } from "@/lib/supabase/session-account";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const ip = clientIpFromRequest(request);
  if (!claimIpRateLimit(`auth:register:${ip}`, 8, 3600)) {
    return NextResponse.json(
      { error: "Trop d'inscriptions depuis cette adresse. Réessayez plus tard." },
      { status: 429 },
    );
  }

  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  const ageConfirmed = body?.ageConfirmed === true;

  if (!ageConfirmed) {
    return NextResponse.json(
      { error: "L'inscription est réservée aux personnes de 18 ans ou plus." },
      { status: 400 },
    );
  }
  if (name.length < 2 || name.length > 80) {
    return NextResponse.json({ error: "Indiquez votre nom." }, { status: 400 });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Indiquez un e-mail valide." }, { status: 400 });
  }
  if (password.length < 8 || password.length > 100) {
    return NextResponse.json({ error: "Le mot de passe doit contenir au moins 8 caractères." }, { status: 400 });
  }

  const route = await createSupabaseRouteClient();
  const mailer = createAuthMailerClient();
  if (!route || !mailer) {
    return NextResponse.json({ error: "L'inscription est indisponible pour le moment." }, { status: 503 });
  }

  // Implicit mailer: confirmation links must work from Gmail without a PKCE verifier cookie.
  const { data, error } = await mailer.auth.signUp({
    email,
    password,
    options: {
      data: { name },
      emailRedirectTo: authSignupRedirectTo(appOrigin(request)),
    },
  });
  if (error || !data.user) {
    const status =
      error?.code === "user_already_exists"
        ? 409
        : error?.code === "over_email_send_rate_limit" || error?.code === "over_request_rate_limit"
          ? 429
          : 400;
    const previewDebug =
      process.env.VERCEL_ENV === "preview"
        ? {
            debugCode: error?.code ?? "no_user",
            debugStatus: typeof error?.status === "number" ? error.status : null,
          }
        : {};
    return NextResponse.json(
      { error: authErrorMessage(error?.code, error?.message ?? ""), ...previewDebug },
      { status },
    );
  }

  if (!data.session) {
    return NextResponse.json({
      account: withPreviewSimulation(accountFromAuthUser(data.user)),
      confirmationRequired: true,
    });
  }

  const { error: sessionError } = await route.supabase.auth.setSession({
    access_token: data.session.access_token,
    refresh_token: data.session.refresh_token,
  });
  if (sessionError) {
    return NextResponse.json({ error: "L'inscription est indisponible pour le moment." }, { status: 503 });
  }

  const loaded = await ensureSupabaseAccount(route.supabase, data.user);
  if ("error" in loaded) {
    await route.supabase.auth.signOut();
    return route.applyCookies(
      NextResponse.json({ error: loaded.error }, { status: loaded.status })
    );
  }

  return route.applyCookies(
    NextResponse.json({
      account: withPreviewSimulation(loaded.account),
      confirmationRequired: false,
    })
  );
}
