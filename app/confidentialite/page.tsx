import type { Metadata } from "next";
import { LegalPage, LegalTodo } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Politique de confidentialité",
  robots: { index: false, follow: false },
};

export default function PrivacyPage() {
  return (
    <LegalPage title="Politique de confidentialité">
      <p>
        Brouillon RGPD à faire relire avant publication. Il décrit le fonctionnement prévu de
        Commercia AI. Il ne remplace pas une analyse d&apos;impact ni une déclaration formelle.
      </p>
      <p>
        Responsable du traitement : <LegalTodo label="identité du responsable du traitement" />.
        Contact pour l&apos;exercice des droits :{" "}
        <LegalTodo label="e-mail d’exercice des droits" />. Délégué à la protection des données, s&apos;il
        est désigné : <LegalTodo label="DPO ou mention d’absence de DPO" />.
      </p>
      <h2 className="font-display text-2xl tracking-tight text-ink">Données collectées</h2>
      <p>
        <strong>Compte.</strong> Nom, e-mail, nom du commerce, offre, mode démo/réel, quotas et
        historique de créations. Le mot de passe est confié à Supabase Auth ; l&apos;application ne le
        conserve pas en clair.
      </p>
      <p>
        <strong>Facturation.</strong> Identifiants client Stripe, statut d&apos;abonnement et
        événements de paiement nécessaires à la gestion de l&apos;accès. Les détails de carte ne
        transitent pas par les serveurs de l&apos;application.
      </p>
      <p>
        <strong>Traitements d&apos;assistance.</strong> En mode réel, le contenu des formulaires utiles à
        la génération est transmis au fournisseur configuré pour produire le résultat. Sur la bêta
        Preview actuelle, les résultats sont des simulations : aucun appel IA réel n&apos;est
        effectué.
      </p>
      <p>
        <strong>Messages.</strong> Les demandes envoyées depuis Contact ou Vos retours sont
        enregistrées pour le suivi. Une personne connectée ne lit que ses propres données de compte
        et de créations.
      </p>
      <h2 className="font-display text-2xl tracking-tight text-ink">Finalités et bases légales</h2>
      <p>
        Bases légales à confirmer par un conseil :{" "}
        <LegalTodo label="bases légales de chaque traitement" />. Finalités prévues : création et
        gestion du compte, fourniture des outils, historique, sécurité, facturation future, et
        traitement des retours.
      </p>
      <h2 className="font-display text-2xl tracking-tight text-ink">Destinataires et stockage</h2>
      <p>
        Sous-traitants à lister formellement :{" "}
        <LegalTodo label="liste des sous-traitants et pays d’hébergement" />. Sont déjà utilisés dans
        le code : Supabase pour les comptes et contenus, Vercel pour l&apos;hébergement de
        l&apos;application, Stripe lorsque le paiement sera activé, et un fournisseur d&apos;e-mails
        pour la confirmation de compte.
      </p>
      <h2 className="font-display text-2xl tracking-tight text-ink">Durées et droits</h2>
      <p>
        Durées de conservation à fixer :{" "}
        <LegalTodo label="durées de conservation par catégorie" />. Les preuves de paiement peuvent
        devoir être conservées plus longtemps que le compte utilisateur.
      </p>
      <p>
        Droits d&apos;accès, de rectification, d&apos;effacement, de limitation, d&apos;opposition et
        de portabilité : contactez l&apos;adresse indiquée ci-dessus, ou utilisez Paramètres →
        suppression de compte lorsque cette fonction est disponible sur votre espace. Réclamation
        possible auprès de la CNIL.
      </p>
    </LegalPage>
  );
}
