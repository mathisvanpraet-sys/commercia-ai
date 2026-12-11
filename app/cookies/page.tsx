import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = { title: "Cookies · Commercia AI" };

export default function CookiesPage() {
  return (
    <LegalPage title="Politique de cookies">
      <p>
        Brouillon à faire relire. Cette page décrit les cookies présents dans le code actuel. Elle ne vaut pas consentement déposé auprès d'une autorité.
      </p>
      <p>
        Le site utilise des cookies indispensables à la connexion. Le cookie commercia_session sert à l'ancienne session locale, lorsqu'elle existe. Les cookies dont le nom commence par sb- conservent la session Supabase. Ils sont limités au site, ne servent pas à la publicité et ne sont pas lus par un outil de mesure d'audience.
      </p>
      <p>
        Aucun cookie publicitaire ni traceur d'audience n'est déposé par l'application. Un bandeau de consentement n'est donc pas affiché pour ces cookies techniques.
      </p>
      <p>
        Vous pouvez les supprimer dans votre navigateur. La connexion à l'espace privé demandera alors de s'identifier à nouveau.
      </p>
    </LegalPage>
  );
}
