import type { Metadata } from "next";
import { LegalPage, LegalTodo } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Politique relative aux cookies",
  robots: { index: false, follow: false },
};

export default function CookiesPage() {
  return (
    <LegalPage title="Politique relative aux cookies">
      <p>
        Brouillon à faire relire. Cette page décrit les cookies présents dans le code actuel. Elle
        ne vaut pas recueil de consentement.
      </p>
      <p>
        Éditeur : <LegalTodo label="identité de l’éditeur, reprise des mentions légales" />.
      </p>
      <h2 className="font-display text-2xl tracking-tight text-ink">Cookies techniques</h2>
      <p>
        <strong>Session.</strong> Cookies Supabase (préfixe <code>sb-</code>) pour rester connecté.
        Un ancien cookie local <code>commercia_session</code> peut encore exister en développement.
        Ces cookies sont limités au site et servent au fonctionnement du compte.
      </p>
      <p>
        <strong>Protection d&apos;accès Preview.</strong> L&apos;environnement de test Vercel peut
        déposer un cookie d&apos;authentification Vercel pour limiter l&apos;accès aux personnes
        invitées. Ce cookie n&apos;est pas un outil publicitaire.
      </p>
      <p>
        <strong>Paiement.</strong> Lors d&apos;un Checkout Stripe, Stripe peut déposer ses propres
        cookies sur ses domaines. Se référer à la politique Stripe. La bêta Preview actuelle ne
        demande aucun paiement.
      </p>
      <h2 className="font-display text-2xl tracking-tight text-ink">Mesure d&apos;audience et publicité</h2>
      <p>
        Dans l&apos;état actuel du code, Commercia AI ne dépose pas de cookie publicitaire ni de
        traceur d&apos;audience. Confirmation avant publication :{" "}
        <LegalTodo label="confirmation absence analytics / publicité" />. Un bandeau de consentement
        n&apos;est donc pas affiché pour les seuls cookies techniques de session.
      </p>
      <p>
        Si un traceur est ajouté plus tard :{" "}
        <LegalTodo label="décision bandeau et liste des traceurs" />.
      </p>
      <p>
        Vous pouvez supprimer les cookies dans votre navigateur. La connexion à l&apos;espace privé
        demandera alors de s&apos;identifier à nouveau.
      </p>
    </LegalPage>
  );
}
