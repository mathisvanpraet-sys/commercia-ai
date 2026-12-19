"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchAccount, type Account } from "@/lib/account";
import { orgFetch } from "@/lib/org/org-api";

export function VideoWorkspace() {
  const [account, setAccount] = useState<Account | null>(null);
  const [ready, setReady] = useState(false);
  const [liveEnabled, setLiveEnabled] = useState(false);
  const [providerId, setProviderId] = useState<string | null>(null);

  useEffect(() => {
    void fetchAccount().then((next) => {
      setAccount(next);
      if (!next?.isAdmin) return;
      void orgFetch("/api/media/video")
        .then((r) => r.json())
        .then((data) => {
          setReady(Boolean(data.ready));
          setLiveEnabled(Boolean(data.liveEnabled));
          setProviderId(typeof data.providerId === "string" ? data.providerId : null);
        })
        .catch(() => undefined);
    });
  }, []);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <section className="surface-card p-5 md:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-turquoise">Pro / Business</p>
        <h1 className="page-title mt-1 font-display">Vidéos IA</h1>
        <p className="mt-3 text-sm leading-6 text-muted">
          La génération vidéo n&apos;est pas ouverte. Aucun formulaire de création n&apos;est proposé,
          aucun rendu fictif n&apos;est affiché, et aucun crédit vidéo n&apos;est débité.
        </p>
        <p className="mt-3 text-sm leading-6 text-muted">
          En attendant, préparez un storyboard dans Video Studio, puis vos visuels et affiches
          depuis les studios déjà disponibles.
        </p>
        {account?.isAdmin ? (
          <p className="mt-4 text-xs text-muted">
            Diagnostic admin — fournisseur : {providerId ?? "non configuré"} · prêt :{" "}
            {ready ? "oui" : "non"} · live : {liveEnabled ? "oui" : "non"}
          </p>
        ) : null}
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <Link href="/studio/video" className="btn-primary w-full sm:w-auto">
            Ouvrir Video Studio
          </Link>
          <Link href="/aide" className="btn-secondary w-full sm:w-auto">
            Voir l&apos;aide
          </Link>
        </div>
      </section>
    </div>
  );
}
