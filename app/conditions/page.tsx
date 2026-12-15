import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Conditions · Commercia AI",
  robots: { index: false, follow: false },
};

export default function TermsPage() {
  return (
    <LegalPage title="Conditions d'utilisation">
      <p>
        Brouillon à faire relire par un conseil avant ouverture au public. Ces conditions ne sont pas
        opposables tant que l&apos;éditeur, l&apos;hébergeur et les mentions d&apos;encaissement ne sont pas
        finalisés dans les mentions légales.
      </p>
      <p>
        Commercia AI aide les commerces à préparer des textes, visuels et plannings marketing. Vous restez
        seul responsable de ce que vous publiez. Les contenus générés doivent être relus avant toute
        diffusion.
      </p>
      <p>
        <strong>Âge et éligibilité.</strong> Le service s&apos;adresse aux professionnels. L&apos;utilisateur
        doit avoir au moins 18 ans et disposer de la capacité juridique pour contracter au nom du commerce
        concerné. Les comptes créés pour un usage personnel hors activité professionnelle ne sont pas
        prévus.
      </p>
      <p>
        <strong>Offres et quotas.</strong> Les limites mensuelles affichées sur la page Tarifs font foi pour
        le volume inclus (ex. Free 5 générations texte, Premium / Pro / Business selon barème publié). Les
        outils disponibles dépendent de l&apos;offre : Instagram, Facebook et descriptions dès Free ;
        promotions et TikTok à partir de Premium ; calendrier et Assistant marketing à partir de Pro ;
        volumes élevés en Business. Certains outils (vidéo, Shopify, multi-établissements) peuvent rester
        non opérationnels jusqu&apos;à activation explicite.
      </p>
      <p>
        <strong>Abonnements et paiements.</strong> Les abonnements payants sont proposés via Stripe lorsque
        le paiement est activé sur l&apos;environnement concerné. Les prix affichés TTC/HT selon le
        paramétrage Stripe. Un paiement refusé peut laisser un accès temporaire (grâce de 7 jours) avant
        retour à l&apos;offre Free. L&apos;annulation se gère via le portail client Stripe. Aucun
        changement de prix n&apos;est effectué sans mise à jour visible de la page Tarifs. En environnement
        de test Stripe, aucun encaissement réel n&apos;a lieu.
      </p>
      <p>
        <strong>Suppression de compte.</strong> Vous pouvez demander la suppression depuis Paramètres. Les
        créations et fichiers associés sont purgés dans la mesure du techniquement possible ; certaines
        preuves de facturation (événements Stripe) peuvent être conservées pour obligations légales et
        comptables.
      </p>
      <p>
        La responsabilité en cas d&apos;interruption, le droit applicable et le tribunal compétent restent à
        rédiger avec un conseil avant commercialisation.
      </p>
    </LegalPage>
  );
}
