import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Mentions légales · Commercia AI",
  robots: { index: false, follow: false },
};

export default function MentionsPage() {
  return (
    <LegalPage title="Mentions légales">
      <p>
        Modèle à finaliser. Ce texte n&apos;est pas un document juridique publié. Avant mise en ligne,
        faites vérifier le contenu et remplacez chaque champ entre crochets.
      </p>
      <p>
        <strong>À compléter avant commercialisation :</strong> [raison sociale et forme juridique] ·
        [adresse complète] · [SIRET] · [directeur de la publication] · [e-mail d&apos;assistance]. Le
        responsable doit avoir 18 ans et la capacité de contracter ; validation juridique recommandée
        (âge / éligibilité professionnelle).
      </p>
      <p>Site : commercia-ai.com.</p>
      <p>Éditeur : [raison sociale et forme juridique].</p>
      <p>Siège : [adresse complète].</p>
      <p>SIRET : [numéro]. Directeur de la publication : [nom].</p>
      <p>
        Contact / support : [adresse e-mail d&apos;assistance] — également via la page{" "}
        <a href="/contact">Contact</a>.
      </p>
      <p>
        Hébergement de l&apos;application : Vercel Inc. Reprenez le nom et l&apos;adresse figurant sur la
        page légale de Vercel au moment du déploiement.
      </p>
      <p>
        Base de comptes, contenus et stockage fichiers : Supabase. Reprenez le nom et l&apos;adresse
        figurant sur la page légale de Supabase au moment du déploiement.
      </p>
      <p>
        Paiements (lorsque activés) : Stripe Payments Europe / Stripe, Inc. selon le compte marchand
        configuré. Mode test possible sans encaissement réel.
      </p>
    </LegalPage>
  );
}
