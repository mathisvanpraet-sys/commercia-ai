import { accountContext } from "@/lib/server/account-source";
import { appOrigin } from "@/lib/site";
import { prepareVerification } from "@/lib/server/store";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const context = await accountContext();
  if (context.kind === "none") return NextResponse.json({ error: "Connectez-vous." }, { status: 401 });

  if (context.kind === "supabase") {
    if (context.authUser.email_confirmed_at) {
      return NextResponse.json({ message: "Cette adresse est déjà confirmée." });
    }
    const email = context.authUser.email;
    if (!email) return NextResponse.json({ error: "Adresse e-mail introuvable." }, { status: 400 });
    const { error } = await context.supabase.auth.resend({
      type: "signup",
      email,
      options: { emailRedirectTo: `${appOrigin(request)}/connexion` },
    });
    if (error) {
      const text = error.message.toLowerCase();
      if (text.includes("rate") || text.includes("once every") || text.includes("security purposes")) {
        return NextResponse.json({ error: "Trop de demandes. Patientez un peu, puis réessayez." }, { status: 429 });
      }
      return NextResponse.json(
        { error: "L'e-mail de confirmation n'a pas pu être envoyé. Vérifiez l'envoi des e-mails dans Supabase." },
        { status: 400 }
      );
    }
    return NextResponse.json({
      message:
        "Supabase a accepté la demande de confirmation. Le message arrive seulement si l'envoi d'e-mails du projet est configuré.",
    });
  }

  const user = context.localUser;
  if (user.emailVerified) {
    return NextResponse.json({ message: "Cette adresse est déjà confirmée." });
  }
  const token = prepareVerification(user.email);
  return NextResponse.json({
    message:
      "Aucun e-mail n'est envoyé pour les anciens comptes locaux. Le lien ci-dessous ne sert qu'à tester la confirmation sur ce serveur.",
    ...(token && process.env.NODE_ENV !== "production"
      ? { previewPath: `/verifier-email?jeton=${token}` }
      : {}),
  });
}
