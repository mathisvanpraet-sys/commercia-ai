import type { Metadata } from "next";
import { LegalPage, LegalTodo } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Conditions générales d'utilisation",
  robots: { index: false, follow: false },
};

export default function TermsPage() {
  return (
    <LegalPage title="Conditions générales d'utilisation">
      <p>
        Brouillon de CGU à faire relire par un conseil avant ouverture au public. Ces conditions ne
        sont pas opposables tant que l&apos;éditeur, l&apos;hébergeur et les mentions
        d&apos;encaissement ne sont pas finalisés dans les mentions légales.
      </p>
      <p>
        Éditeur : <LegalTodo label="identité de l’éditeur, reprise des mentions légales" />. Contact :{" "}
        <LegalTodo label="e-mail d’assistance réel" />.
      </p>
      <p>
        Les conditions de vente des offres payantes figurent dans les{" "}
        <a href="/cgv">conditions générales de vente</a>, également en brouillon.
      </p>
      <h2 className="font-display text-2xl tracking-tight text-ink">Objet</h2>
      <p>
        Commercia AI aide les commerces à préparer des textes, visuels et plannings marketing. Vous
        restez seul responsable de ce que vous publiez. Les contenus proposés doivent être relus
        avant toute diffusion. L&apos;application ne publie pas automatiquement sur Instagram,
        Facebook, TikTok ou Shopify.
      </p>
      <h2 className="font-display text-2xl tracking-tight text-ink">Âge et éligibilité</h2>
      <p>
        Le service s&apos;adresse aux professionnels. L&apos;utilisateur doit avoir au moins 18 ans et
        disposer de la capacité juridique pour contracter au nom du commerce concerné. Les comptes
        créés pour un usage personnel hors activité professionnelle ne sont pas prévus.
      </p>
      <h2 className="font-display text-2xl tracking-tight text-ink">Compte</h2>
      <p>
        L&apos;inscription exige une adresse e-mail valide et la confirmation de cette adresse. Vous
        êtes responsable de la confidentialité de vos identifiants. Un compte non confirmé ne peut
        pas accéder à l&apos;espace privé.
      </p>
      <h2 className="font-display text-2xl tracking-tight text-ink">Offres et outils</h2>
      <p>
        Les limites mensuelles affichées sur la page Tarifs font foi pour le volume inclus. Les
        outils disponibles dépendent de l&apos;offre : Instagram, Facebook et descriptions dès Free ;
        promotions, TikTok, visuels, affiches et avis à partir de Premium ; calendrier et Assistant
        marketing à partir de Pro. L&apos;espace Business affiche des quotas plus élevés ;
        multi-établissements, équipe et campagnes partagées restent en développement. Les vidéos IA et
        Shopify restent indisponibles tant qu&apos;ils ne sont pas activés explicitement.
      </p>
      <p>
        Sur la bêta Preview, les générations sont des simulations. Aucun appel IA réel n&apos;est
        effectué et aucun crédit n&apos;est débité. Les quotas restent affichés pour illustrer les
        formules.
      </p>
      <h2 className="font-display text-2xl tracking-tight text-ink">Suppression de compte</h2>
      <p>
        Vous pouvez demander la suppression depuis Paramètres. Les créations et fichiers associés
        sont purgés dans la mesure du techniquement possible. Certaines preuves de facturation
        pourront être conservées pour obligations légales et comptables, une fois les paiements
        activés.
      </p>
      <h2 className="font-display text-2xl tracking-tight text-ink">Responsabilité et droit applicable</h2>
      <p>
        Responsabilité en cas d&apos;interruption :{" "}
        <LegalTodo label="clause de responsabilité à rédiger avec un conseil" />.
      </p>
      <p>
        Droit applicable : <LegalTodo label="droit applicable" />. Tribunal compétent :{" "}
        <LegalTodo label="tribunal compétent" />.
      </p>
    </LegalPage>
  );
}
