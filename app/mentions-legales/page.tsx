import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = { title: "Mentions légales · Commercia AI" };

export default function MentionsPage() {
  return (
    <LegalPage title="Mentions légales">
      <p>
        Cette page est un modèle. Elle ne constitue pas un document juridique publié. Avant la mise en ligne, faites vérifier le texte et remplacez chaque champ entre crochets.
      </p>
      <p>Site : commercia-ai.com.</p>
      <p>Éditeur : [raison sociale et forme juridique].</p>
      <p>Siège : [adresse complète].</p>
      <p>SIRET : [numéro]. Directeur de la publication : [nom].</p>
      <p>Contact : [adresse e-mail d'assistance].</p>
      <p>
        Hébergement de l'application : Vercel Inc. Reprenez le nom et l'adresse figurant sur la page légale de Vercel au moment du déploiement.
      </p>
      <p>
        Base de comptes et de contenus : Supabase. Reprenez le nom et l'adresse figurant sur la page légale de Supabase au moment du déploiement.
      </p>
    </LegalPage>
  );
}
