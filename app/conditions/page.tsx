import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = { title: "Conditions · Commercia AI" };

export default function TermsPage() {
  return (
    <LegalPage title="Conditions d'utilisation">
      <p>
        Brouillon à faire relire. Ces conditions ne sont pas en vigueur tant que l'éditeur, l'hébergeur et l'encaissement ne sont pas indiqués dans les mentions légales.
      </p>
      <p>
        Commercia AI aide à préparer des textes pour un commerce. Vous restez responsable de ce que vous publiez. Les résultats, surtout en démonstration, doivent être relus avant toute publication.
      </p>
      <p>
        Les limites mensuelles affichées sont de 5 générations pour Free, 80 pour Premium, 300 pour Pro et 1 000 pour Business. Instagram, Facebook et les descriptions sont ouverts dès Free. Les promotions et TikTok commencent à Premium. Le calendrier et l'Assistant marketing commencent à Pro. Business reprend les mêmes outils que Pro, avec un volume plus élevé. La gestion de plusieurs établissements, les comptes multiples et les outils marketing multi-établissements ne sont pas encore utilisables.
      </p>
      <p>
        Aucun paiement n'est encaissé dans cette version. L'offre d'un compte est attribuée par l'administrateur. Les prix affichés ne deviennent exigibles qu'après l'activation d'un paiement et une relecture juridique.
      </p>
      <p>
        La responsabilité en cas d'interruption, le droit applicable et le tribunal compétent restent à rédiger avec un conseil avant commercialisation.
      </p>
    </LegalPage>
  );
}
