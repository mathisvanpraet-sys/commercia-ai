import type { Metadata } from "next";
import { LegalPage, LegalTodo } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Conditions générales de vente",
  robots: { index: false, follow: false },
};

export default function CgvPage() {
  return (
    <LegalPage title="Conditions générales de vente">
      <p>
        Brouillon de CGV préparé parce que des offres payantes sont décrites sur la page Tarifs.
        Ces conditions ne sont pas opposables. Aucun paiement n&apos;est demandé pendant la bêta
        Preview.
      </p>
      <p>
        Vendeur : <LegalTodo label="identité du vendeur, reprise des mentions légales" />. Contact
        facturation : <LegalTodo label="e-mail facturation réel" />.
      </p>
      <h2 className="font-display text-2xl tracking-tight text-ink">Offres</h2>
      <p>
        Les offres Free, Premium, Pro et Business, leurs prix et leurs quotas sont ceux affichés
        sur la page <a href="/tarifs">Tarifs</a> au moment de la souscription. Alignement TTC/HT
        avec le paramétrage Stripe : <LegalTodo label="mentions de prix TTC ou HT" />.
      </p>
      <p>
        L&apos;offre Free est gratuite. Les offres payantes ne seront encaissées que lorsque le
        paiement sera activé sur l&apos;environnement concerné. En environnement de test, aucun
        encaissement réel n&apos;a lieu.
      </p>
      <h2 className="font-display text-2xl tracking-tight text-ink">Commande et paiement</h2>
      <p>
        Lorsque le paiement sera ouvert, la souscription passera par Stripe. Un paiement refusé
        peut laisser un accès temporaire avant retour à l&apos;offre Free, selon le fonctionnement
        décrit dans l&apos;application. Prestataire de paiement :{" "}
        <LegalTodo label="entité Stripe et modalités de facturation" />.
      </p>
      <h2 className="font-display text-2xl tracking-tight text-ink">Durée, renouvellement, résiliation</h2>
      <p>
        Durée et reconduction : <LegalTodo label="durée d’abonnement et reconduction" />. Annulation :
        via le portail client Stripe une fois le paiement activé, sauf autre procédure à confirmer
        par un conseil.
      </p>
      <h2 className="font-display text-2xl tracking-tight text-ink">Rétractation et remboursement</h2>
      <p>
        Politique applicable aux professionnels :{" "}
        <LegalTodo label="droit de rétractation et remboursements" />. Aucune règle de remboursement
        n&apos;est affirmée ici tant qu&apos;elle n&apos;a pas été validée.
      </p>
      <h2 className="font-display text-2xl tracking-tight text-ink">Droit applicable</h2>
      <p>
        Droit applicable : <LegalTodo label="droit applicable" />. Tribunal compétent :{" "}
        <LegalTodo label="tribunal compétent" />.
      </p>
    </LegalPage>
  );
}
