import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = { title: "Confidentialité · Commercia AI" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Politique de confidentialité">
      <p>
        Brouillon à faire relire avant publication. Il décrit le fonctionnement prévu de Commercia AI. Il ne remplace pas une déclaration ou une analyse juridique.
      </p>
      <p>
        Le compte enregistre un nom, une adresse e-mail, le nom du commerce, l'offre, le mode démo ou réel, et les textes générés. Le mot de passe est confié à Supabase Auth. L'application ne le conserve pas en clair.
      </p>
      <p>
        Les comptes, offres, quotas et créations sont stockés dans le projet Supabase de l'éditeur. Une personne connectée ne peut lire que les siens. Un message de contact est destiné à la même base, sans être lisible par les autres visiteurs. Aucun e-mail n'est envoyé tant qu'une adresse d'assistance n'est pas choisie.
      </p>
      <p>
        En mode réel, le contenu du formulaire de génération est transmis à OpenAI pour rédiger le texte. En mode démo, aucun appel n'est fait à OpenAI et le résultat est signalé comme un exemple.
      </p>
      <p>
        Les droits d'accès, de rectification et de suppression, la durée de conservation et la base légale doivent être précisés avec un conseil avant l'ouverture au public. Les nouveaux comptes Supabase et les nouveaux messages de contact ne sont pas écrits dans l'ancien fichier local.
      </p>
    </LegalPage>
  );
}
