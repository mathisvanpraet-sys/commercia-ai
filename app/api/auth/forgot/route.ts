import { authRecoveryRedirectTo } from "@/lib/auth/redirects";
import { claimIpRateLimit, clientIpFromRequest } from "@/lib/server/ip-rate-limit";
import { appOrigin } from "@/lib/site";
import { createAuthMailerClient } from "@/lib/supabase/auth-mailer";
import { NextResponse } from "next/server";

const accepted =
  "Si un compte correspond à cet e-mail, un lien de réinitialisation a été demandé. Vérifiez votre boîte mail et ouvrez-le dans ce même navigateur.";

function resetError(code: string | undefined, message: string) {
  const text = message.toLowerCase();
  if (code === "email_address_invalid") return "Indiquez un e-mail valide.";
  if (text.includes("redirect")) {
    return "L'adresse de retour n'est pas autorisée dans Supabase. Ajoutez-la dans Authentication, URL Configuration.";
  }
  if (
    code === "over_email_send_rate_limit" ||
    code === "over_request_rate_limit" ||
    text.includes("rate limit") ||
    text.includes("once every") ||
    text.includes("security purposes")
  ) {
    return "Trop de demandes. Patientez un peu, puis réessayez.";
  }
  if (text.includes("sending") || text.includes("smtp")) {
    return "L'e-mail n'a pas pu être envoyé. Le service d'envoi n'est pas opérationnel.";
  }
  return "La demande n'a pas abouti. Réessayez.";
}

/**
 * Password recovery via Supabase Auth mailer only (Preview SMTP = Resend).
 * Uses implicit email tokens (not PKCE) so Gmail clicks can establish a session.
 *
 * Production: sends enabled by default (VERCEL_ENV=production).
 * Preview/local: blocked unless AUTH_RECOVERY_SENDS_ENABLED=1|true.
 */
function recoverySendsEnabled(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  if ((env.VERCEL_ENV || "").trim() === "production") return true;
  return env.AUTH_RECOVERY_SENDS_ENABLED === "1" || env.AUTH_RECOVERY_SENDS_ENABLED === "true";
}

const RECOVERY_SENDS_ENABLED = recoverySendsEnabled();

export async function POST(request: Request) {
  const ip = clientIpFromRequest(request);
  if (!claimIpRateLimit(`auth:forgot:${ip}`, 5, 600)) {
    return NextResponse.json(
      { error: "Trop de demandes de réinitialisation. Réessayez dans quelques minutes." },
      { status: 429 },
    );
  }

  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Indiquez un e-mail valide." }, { status: 400 });
  }

  if (!RECOVERY_SENDS_ENABLED) {
    return NextResponse.json(
      {
        error:
          "Les e-mails de récupération sont temporairement suspendus hors Production le temps de valider le callback. Sur Preview, définissez AUTH_RECOVERY_SENDS_ENABLED=1.",
        via: "recovery_send_blocked",
      },
      { status: 503 },
    );
  }

  const redirectTo = authRecoveryRedirectTo(appOrigin(request));
  const supabase = createAuthMailerClient();
  if (!supabase) {
    return NextResponse.json({ error: "La réinitialisation est indisponible pour le moment." }, { status: 503 });
  }

  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
  if (error) {
    return NextResponse.json({ error: resetError(error.code, error.message) }, { status: 400 });
  }

  return NextResponse.json({
    message: accepted,
    via: "supabase_auth_smtp_implicit",
  });
}
