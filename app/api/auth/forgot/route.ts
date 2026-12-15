import { authRecoveryRedirectTo } from "@/lib/auth/redirects";
import { claimIpRateLimit, clientIpFromRequest } from "@/lib/server/ip-rate-limit";
import { appOrigin } from "@/lib/site";
import { mailConfig, recoveryEmail, sendMail } from "@/lib/server/mail";
import { createSupabaseAdminClient } from "@/lib/server/supabase-admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

const accepted =
  "Si un compte correspond à cet e-mail, la demande a été acceptée. Le lien n'arrive que si l'envoi d'e-mails est configuré.";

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

  const redirectTo = authRecoveryRedirectTo(appOrigin(request));
  const admin = createSupabaseAdminClient();
  const mail = mailConfig();

  if (admin && mail) {
    const { data, error } = await admin.auth.admin.generateLink({
      type: "recovery",
      email,
      options: { redirectTo },
    });
    const link = data?.properties?.action_link;
    if (error || !link) {
      const missing = error?.code === "user_not_found" || (error?.message ?? "").toLowerCase().includes("not found");
      if (missing) return NextResponse.json({ message: accepted, delivered: false });
      return NextResponse.json(
        { error: resetError(error?.code, error?.message ?? "lien indisponible") },
        { status: 400 }
      );
    }
    const sent = await sendMail({
      to: email,
      subject: "Nouveau mot de passe — Commercia AI",
      html: recoveryEmail(link),
    });
    if (!sent.ok) return NextResponse.json({ error: sent.error }, { status: 502 });
    return NextResponse.json({
      message: "Le lien de réinitialisation a été envoyé. Ouvrez-le dans ce même navigateur.",
      delivered: true,
    });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: "La réinitialisation est indisponible pour le moment." }, { status: 503 });
  }

  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
  if (error) {
    return NextResponse.json({ error: resetError(error.code, error.message) }, { status: 400 });
  }

  return NextResponse.json({ message: accepted, delivered: false });
}
