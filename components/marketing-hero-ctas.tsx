"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchAccount } from "@/lib/account";

export function MarketingHeroCtas() {
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void fetchAccount().then((account) => {
      if (!cancelled) setSignedIn(Boolean(account));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (signedIn) {
    return (
      <>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/dashboard" className="btn-primary">
            Ouvrir mon tableau de bord
          </Link>
          <Link href="/outils/instagram" className="btn-secondary">
            Créer une publication
          </Link>
        </div>
        <p className="mt-5 text-sm text-muted">Vous êtes connecté — continuez là où vous vous êtes arrêté.</p>
      </>
    );
  }

  return (
    <>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link href="/inscription" className="btn-primary">
          Créer un compte gratuit
        </Link>
        <Link href="/tarifs" className="btn-secondary">
          Comparer les offres
        </Link>
      </div>
      <p className="mt-5 text-sm text-muted">5 textes offerts · sans carte pour démarrer</p>
    </>
  );
}
