"use client";

import { useState } from "react";
import { openBillingPortal, type Account } from "@/lib/account";

function formatGraceDate(iso: string) {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  return new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(new Date(ms));
}

export function BillingGraceBanner({ account }: { account: Account | null }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const billing = account?.billing;
  if (!account || account.isAdmin || !billing?.paymentIssue || !billing.graceExpiresAt) {
    return null;
  }

  async function regularize() {
    setError(null);
    setBusy(true);
    try {
      const url = await openBillingPortal();
      window.location.assign(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Régularisation impossible.");
      setBusy(false);
    }
  }

  return (
    <div className="mb-6 rounded-[1.25rem] border border-warm/40 bg-warm/10 px-4 py-4 text-sm text-ink md:px-5">
      <p className="font-semibold text-warm">Paiement refusé</p>
      <p className="mt-1 text-muted">
        Votre offre reste active jusqu&apos;au{" "}
        <span className="font-medium text-ink">{formatGraceDate(billing.graceExpiresAt)}</span>{" "}
        (UTC). Régularisez votre moyen de paiement pour conserver vos avantages.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={regularize}
          disabled={busy || !billing.hasCustomer}
          className="rounded-full bg-warm px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy ? "Ouverture…" : "Régulariser le paiement"}
        </button>
        {!billing.hasCustomer && (
          <p className="text-xs text-muted">Client Stripe introuvable pour ce compte.</p>
        )}
        {error && <p className="text-xs text-warm">{error}</p>}
      </div>
    </div>
  );
}
