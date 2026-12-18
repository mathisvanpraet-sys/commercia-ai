import { claimIpRateLimit, clientIpFromRequest } from "@/lib/server/ip-rate-limit";
import { accountContext } from "@/lib/server/account-source";
import { prepareVerification } from "@/lib/server/store";
import { authSignupRedirectTo } from "@/lib/auth/redirects";
import { appOrigin } from "@/lib/site";
import { createAuthMailerClient } from "@/lib/supabase/auth-mailer";
import { NextResponse } from "next/server";

const acceptedUnauth =
  "Si un compte non confirmé correspond à cet e-mail, un nouveau lien a été demandé. Vérifiez votre boîte de réception.";

function resendRateLimited(message: string) {
  const text = message.toLowerCase();
  return text.includes("rate") || text.includes("once every") || text.includes("security purposes");
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const emailFromBody = typeof body?.email === "string" ? body.email.trim() : "";
  const redirectTo = authSignupRedirectTo(appOrigin(request));

  const context = await accountContext();

  // After signup with Confirm Email, there is often no session — allow resend by e-mail.
  if (context.kind === "none") {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailFromBody)) {
      return NextResponse.json({ error: "Indiquez un e-mail valide." }, { status: 400 });
    }
    const ip = clientIpFromRequest(request);
    if (!claimIpRateLimit(`auth:verification:${ip}`, 5, 600)) {
      return NextResponse.json(
        { error: "Trop de demandes. Patientez un peu, puis réessayez." },
        { status: 429 },
      );
    }
    const mailer = createAuthMailerClient();
    if (!mailer) {
      return NextResponse.json(
        { error: "La confirmation est indisponible pour le moment." },
        { status: 503 },
      );
    }
    const { error } = await mailer.auth.resend({
      type: "signup",
      email: emailFromBody,
      options: { emailRedirectTo: redirectTo },
    });
    if (error && resendRateLimited(error.message)) {
      return NextResponse.json(
        { error: "Trop de demandes. Patientez un peu, puis réessayez." },
        { status: 429 },
      );
    }
    // Generic response — do not reveal whether the address exists.
    return NextResponse.json({ message: acceptedUnauth });
  }

  if (context.kind === "supabase") {
    if (context.authUser.email_confirmed_at) {
      return NextResponse.json({ message: "Cette adresse est déjà confirmée." });
    }
    const email = context.authUser.email;
    if (!email) return NextResponse.json({ error: "Adresse e-mail introuvable." }, { status: 400 });
    const mailer = createAuthMailerClient();
    if (!mailer) {
      return NextResponse.json(
        { error: "La confirmation est indisponible pour le moment." },
        { status: 503 },
      );
    }
    const { error } = await mailer.auth.resend({
      type: "signup",
      email,
      options: { emailRedirectTo: redirectTo },
    });
    if (error) {
      if (resendRateLimited(error.message)) {
        return NextResponse.json(
          { error: "Trop de demandes. Patientez un peu, puis réessayez." },
          { status: 429 },
        );
      }
      return NextResponse.json(
        {
          error:
            "L'e-mail de confirmation n'a pas pu être envoyé. Vérifiez l'envoi des e-mails dans Supabase.",
        },
        { status: 400 },
      );
    }
    return NextResponse.json({
      message:
        "Supabase a accepté la demande de confirmation. Le message arrive seulement si l'envoi d'e-mails du projet est configuré.",
    });
  }

  // Local accounts exist only outside production (C2 / C5).
  const user = context.localUser;
  if (user.emailVerified) {
    return NextResponse.json({ message: "Cette adresse est déjà confirmée." });
  }
  const token = prepareVerification(user.email);
  return NextResponse.json({
    message:
      "Mode développement : aucun e-mail n'est envoyé pour les comptes locaux. Utilisez le lien de test ci-dessous.",
    ...(token ? { previewPath: `/verifier-email?jeton=${token}` } : {}),
  });
}
