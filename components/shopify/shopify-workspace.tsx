"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchAccount, type Account } from "@/lib/account";
import { orgFetch } from "@/lib/org/org-api";

export function ShopifyWorkspace() {
  const [account, setAccount] = useState<Account | null>(null);
  const [appConfigured, setAppConfigured] = useState(false);
  const [tableReady, setTableReady] = useState(false);

  useEffect(() => {
    void fetchAccount().then((next) => {
      setAccount(next);
      if (!next?.isAdmin) return;
      void orgFetch("/api/shopify/status")
        .then((r) => r.json())
        .then((data) => {
          setAppConfigured(Boolean(data.appConfigured));
          setTableReady(Boolean(data.tableReady));
        })
        .catch(() => undefined);
    });
  }, []);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <section className="surface-card p-5 md:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-turquoise">Business</p>
        <h1 className="page-title mt-1 font-display">Shopify</h1>
        <p className="mt-3 text-sm leading-6 text-muted">
          La connexion Shopify n&apos;est pas ouverte. Aucun domaine boutique n&apos;est demandé,
          aucune boutique n&apos;est lue, et aucune publication n&apos;est envoyée.
        </p>
        <p className="mt-3 text-sm leading-6 text-muted">
          Vous pouvez déjà préparer descriptions et publications, puis les coller vous-même dans
          votre boutique.
        </p>
        {account?.isAdmin ? (
          <p className="mt-4 text-xs text-muted">
            Diagnostic admin — app : {appConfigured ? "oui" : "non"} · table :{" "}
            {tableReady ? "oui" : "non"}
          </p>
        ) : null}
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <Link href="/outils/descriptions" className="btn-primary w-full sm:w-auto">
            Préparer une description
          </Link>
          <Link href="/aide" className="btn-secondary w-full sm:w-auto">
            Voir l&apos;aide
          </Link>
        </div>
      </section>
    </div>
  );
}
