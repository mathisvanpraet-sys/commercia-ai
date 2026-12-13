"use client";

import { useSearchParams } from "next/navigation";

type Props = {
  kind: "success" | "cancel";
};

export function BillingReturnNotice({ kind }: Props) {
  const paiement = useSearchParams().get("paiement");
  const expected = kind === "success" ? "ok" : "annule";
  if (paiement !== expected) return null;

  if (kind === "success") {
    return (
      <div className="mt-6 rounded-3xl border border-pine/30 bg-sand p-5 text-sm leading-6 text-muted">
        Paiement reçu côté Stripe. Votre offre sera mise à jour dès que la confirmation sécurisée
        aura été traitée. Cette page ne change pas votre abonnement à elle seule — actualisez-la
        dans un instant si le plan n&apos;a pas encore changé.
      </div>
    );
  }

  return (
    <div className="mt-6 rounded-3xl border border-line bg-card p-5 text-sm leading-6 text-muted">
      Paiement annulé. Aucun montant n&apos;a été encaissé et votre offre actuelle n&apos;a pas
      changé. Vous pouvez choisir une offre ci-dessous quand vous le souhaitez.
    </div>
  );
}
