import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Cookies · Commercia AI",
  robots: { index: false, follow: false },
};

export default function CookiesPage() {
  return (
    <LegalPage title="Politique de cookies">
      <p>
        Brouillon à faire relire. Cette page décrit les cookies présents dans le code actuel. Elle ne vaut
        pas consentement déposé auprès d&apos;une autorité.
      </p>
      <p>
        <strong>Cookies techniques indispensables.</strong> Session Supabase (préfixe{" "}
        <code>sb-</code>) pour rester connecté. Ancien cookie local{" "}
        <code>commercia_session</code> s&apos;il existe encore en développement. Ces cookies sont limités
        au site, ne servent pas à la publicité et ne sont pas lus par un outil de mesure d&apos;audience
        intégré à l&apos;application.
      </p>
      <p>
        <strong>Paiement.</strong> Lors d&apos;un Checkout Stripe, Stripe peut déposer ses propres cookies
        sur ses domaines ; se référer à la politique Stripe.
      </p>
      <p>
        Aucun cookie publicitaire ni traceur d&apos;audience n&apos;est déposé par Commercia AI dans
        l&apos;état actuel du code. Un bandeau de consentement n&apos;est donc pas affiché pour les seuls
        cookies techniques de session.
      </p>
      <p>
        Vous pouvez supprimer les cookies dans votre navigateur. La connexion à l&apos;espace privé
        demandera alors de s&apos;identifier à nouveau.
      </p>
    </LegalPage>
  );
}
