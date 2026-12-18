import type { Metadata } from "next";
import { LegalPage, LegalTodo } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Mentions légales",
  robots: { index: false, follow: false },
};

export default function MentionsPage() {
  return (
    <LegalPage title="Mentions légales">
      <p>
        Brouillon destiné à une relecture humaine. Ces mentions ne sont pas publiées et ne
        constituent pas un document juridique opposable.
      </p>
      <p>
        Site concerné : commercia-ai.com et les environnements de démonstration associés.
      </p>
      <h2 className="font-display text-2xl tracking-tight text-ink">Éditeur</h2>
      <p>
        Raison sociale et forme juridique : <LegalTodo label="raison sociale et forme juridique" />
      </p>
      <p>
        Siège social : <LegalTodo label="adresse complète du siège" />
      </p>
      <p>
        Numéro SIRET : <LegalTodo label="SIRET" />
      </p>
      <p>
        Numéro de TVA intracommunautaire, s&apos;il existe :{" "}
        <LegalTodo label="numéro de TVA ou mention d’exonération" />
      </p>
      <p>
        Directeur de la publication : <LegalTodo label="nom du directeur de la publication" />
      </p>
      <p>
        Contact / assistance : <LegalTodo label="e-mail d’assistance réel" /> — formulaire disponible
        via la page <a href="/contact">Contact</a>.
      </p>
      <h2 className="font-display text-2xl tracking-tight text-ink">Hébergement</h2>
      <p>
        Application : Vercel Inc. Nom commercial, forme et adresse à reprendre depuis la page légale
        Vercel au moment de la publication : <LegalTodo label="identité et adresse Vercel" />
      </p>
      <p>
        Comptes, contenus et fichiers : Supabase. Identité et adresse à reprendre depuis la page
        légale Supabase au moment de la publication :{" "}
        <LegalTodo label="identité et adresse Supabase" />
      </p>
      <p>
        Paiements, lorsqu&apos;ils seront activés : Stripe, selon le compte marchand réellement
        configuré. Entité à confirmer : <LegalTodo label="entité Stripe applicable" />
      </p>
      <p>
        Le responsable doit avoir 18 ans et la capacité de contracter. Une validation juridique
        reste nécessaire avant toute ouverture commerciale.
      </p>
    </LegalPage>
  );
}
