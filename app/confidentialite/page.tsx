import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Confidentialité · Commercia AI",
  robots: { index: false, follow: false },
};

export default function PrivacyPage() {
  return (
    <LegalPage title="Politique de confidentialité">
      <p>
        Brouillon RGPD à faire relire avant publication. Il décrit le fonctionnement prévu de Commercia AI
        et ne remplace pas une analyse d&apos;impact ni une déclaration formelle.
      </p>
      <p>
        <strong>Données de compte.</strong> Nom, e-mail, nom du commerce, offre, mode démo/réel, quotas et
        historique de créations. Le mot de passe est confié à Supabase Auth ; l&apos;application ne le
        conserve pas en clair.
      </p>
      <p>
        <strong>Facturation.</strong> Identifiants client Stripe, statut d&apos;abonnement et événements de
        paiement nécessaires à la gestion de l&apos;accès. Les détails de carte ne transitent pas par nos
        serveurs (Stripe Checkout / Portail).
      </p>
      <p>
        <strong>Traitements IA.</strong> En mode réel, le contenu des formulaires utiles à la génération est
        transmis au fournisseur d&apos;IA (ex. OpenAI) pour produire le résultat. En mode démo, aucun appel
        externe n&apos;est effectué, aucun crédit n&apos;est consommé, et le résultat est signalé comme
        exemple.
      </p>
      <p>
        <strong>Stockage.</strong> Comptes, quotas et créations dans le projet Supabase de l&apos;éditeur ;
        fichiers image éventuels dans le stockage associé. Une personne connectée ne lit que ses propres
        données. Les messages de contact sont destinés à la même base, sans lecture croisée entre visiteurs.
      </p>
      <p>
        <strong>Droits.</strong> Accès, rectification, suppression (Paramètres → suppression de compte),
        limitation et opposition : contactez le support indiqué dans les mentions légales. Délais de
        conservation, bases légales et sous-traitants seront précisés avec un conseil avant ouverture au
        public. Les preuves de paiement peuvent être conservées plus longtemps que le compte utilisateur.
      </p>
    </LegalPage>
  );
}
