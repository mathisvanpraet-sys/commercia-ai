"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchAccount, fetchCreations, type Account, type Creation } from "@/lib/account";
import { orgFetch } from "@/lib/org/org-api";
import {
  buildIntelligenceSnapshot,
  intelligenceRecommendations,
  type IntelligenceSnapshot,
} from "@/lib/intelligence";

export function IntelligenceDashboard() {
  const [account, setAccount] = useState<Account | null>(null);
  const [snapshot, setSnapshot] = useState<IntelligenceSnapshot | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      const nextAccount = await fetchAccount();
      const creations = await fetchCreations().catch(() => [] as Creation[]);
      let calendars: Array<{ id: string }> = [];
      try {
        const response = await orgFetch("/api/calendrier");
        if (response.ok) {
          const data = await response.json().catch(() => ({}));
          calendars = Array.isArray(data.calendars) ? data.calendars : [];
        }
      } catch {
        calendars = [];
      }
      let campaigns: Array<{ id: string }> | null = null;
      try {
        const response = await orgFetch("/api/marketing/campaigns");
        if (response.ok) {
          const data = await response.json().catch(() => ({}));
          campaigns = Array.isArray(data.campaigns) ? data.campaigns : [];
        }
      } catch {
        campaigns = null;
      }
      if (!active) return;
      setAccount(nextAccount);
      setSnapshot(buildIntelligenceSnapshot({ creations, calendars, campaigns }));
      setLoaded(true);
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const cards = snapshot
    ? [
        { label: "Créations", value: String(snapshot.creationsTotal), hint: "Bibliothèque réelle" },
        { label: "Visuels", value: String(snapshot.imageCreations), hint: "Images enregistrées" },
        { label: "Calendriers", value: String(snapshot.calendarsTotal), hint: "Plannings enregistrés" },
        {
          label: "Campagnes",
          value: snapshot.campaignsAvailable ? String(snapshot.campaignsTotal ?? 0) : "—",
          hint: snapshot.campaignsAvailable ? "Campagnes Business" : "Données non disponibles",
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      <section className="surface-card p-5 md:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-turquoise">
          Marketing Intelligence
        </p>
        <h1 className="page-title mt-1 font-display">Suivi réel de votre activité</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-muted">
          Uniquement les créations, calendriers et campagnes déjà enregistrés. Aucune performance
          commerciale n&apos;est inventée.
        </p>
      </section>

      {!loaded ? (
        <p className="text-sm text-muted">Chargement des indicateurs…</p>
      ) : (
        <>
          <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {cards.map((card) => (
              <article key={card.label} className="surface-card p-5">
                <p className="text-xs uppercase tracking-[0.14em] text-muted">{card.label}</p>
                <p className="mt-3 font-display text-4xl">{card.value}</p>
                <p className="mt-2 text-sm text-muted">{card.hint}</p>
              </article>
            ))}
          </section>
          <section className="surface-card p-5">
            <h2 className="font-display text-2xl">Performances renseignées</h2>
            <p className="mt-3 text-sm leading-6 text-muted">{snapshot?.salesNote}</p>
          </section>
          <section className="surface-card p-5">
            <h2 className="font-display text-2xl">Recommandations</h2>
            <ul className="mt-4 space-y-3">
              {snapshot
                ? intelligenceRecommendations(snapshot).map((tip) => (
                    <li key={tip.text}>
                      <Link href={tip.href} className="text-sm leading-6 text-electric">
                        {tip.text}
                      </Link>
                    </li>
                  ))
                : null}
            </ul>
            {account?.previewSimulation ? (
              <p className="mt-4 text-sm text-warm">
                Preview : les volumes affichés viennent de vos essais simulés, pas d&apos;une IA réelle.
              </p>
            ) : null}
          </section>
        </>
      )}
    </div>
  );
}
