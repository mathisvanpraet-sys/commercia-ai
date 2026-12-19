"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchAccountDetailed, fetchCreations, type Account, type Creation } from "@/lib/account";
import { planAllows } from "@/lib/catalog";
import { getStudio, studioUnlocked, type StudioId } from "@/lib/studios";
import { CampaignBuilder } from "@/components/studio/campaign-builder";
import { DesignWorkspace } from "@/components/studio/design-workspace";
import { LockedStudio } from "@/components/studio/locked-studio";
import { VideoStoryboard } from "@/components/studio/video-storyboard";
import { CalendarWorkspace } from "@/components/calendar/calendar-workspace";
import { PlvWorkspace } from "@/components/plv/plv-workspace";

type Action = {
  href: string;
  title: string;
  detail: string;
  minPlan?: "free" | "premium" | "pro" | "business";
};

const SOCIAL_ACTIONS: Action[] = [
  {
    href: "/outils/visuels?prefill=1&format=Instagram%20carr%C3%A9",
    title: "Création Instagram",
    detail: "Visuel + overlay. Premium.",
    minPlan: "premium",
  },
  {
    href: "/outils/visuels?prefill=1&format=Facebook",
    title: "Création Facebook",
    detail: "Visuel paysage. Premium.",
    minPlan: "premium",
  },
  {
    href: "/outils/visuels?prefill=1&format=Story",
    title: "Création verticale",
    detail: "Story / format TikTok visuel. Premium.",
    minPlan: "premium",
  },
  {
    href: "/studio/calendar",
    title: "Calendrier de publications",
    detail: "Planning Pro.",
    minPlan: "pro",
  },
  {
    href: "/creations",
    title: "Bibliothèque de contenus",
    detail: "Historique réel du compte.",
  },
  {
    href: "/studio/campaigns",
    title: "Préparer une campagne sociale",
    detail: "Brief unique vers visuels et textes.",
    minPlan: "premium",
  },
];

const SOCIAL_SECONDARY: Action[] = [
  { href: "/outils/instagram", title: "Texte Instagram", detail: "Accompagnement, offre Free." },
  { href: "/outils/facebook", title: "Texte Facebook", detail: "Accompagnement, offre Free." },
  { href: "/outils/publications", title: "Texte publication", detail: "Accompagnement, offre Free." },
  { href: "/outils/descriptions", title: "Description produit", detail: "Fiche produit, offre Free." },
  { href: "/outils/promotions", title: "Texte promotion", detail: "Accompagnement Premium.", minPlan: "premium" },
  { href: "/outils/tiktok", title: "Idées TikTok", detail: "Concepts texte, pas une vidéo.", minPlan: "premium" },
];

function ActionGrid({
  actions,
  account,
}: {
  actions: Action[];
  account: Account | null;
}) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {actions.map((action) => {
        const allowed =
          !action.minPlan ||
          Boolean(account?.isAdmin) ||
          (account ? planAllows(account.plan, action.minPlan) : false);
        return (
          <Link
            key={action.href + action.title}
            href={allowed ? action.href : "/tarifs"}
            className="surface-card surface-card-hover p-5"
          >
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-violet">
              {allowed ? "Action réelle" : `Dès ${action.minPlan}`}
            </p>
            <h2 className="mt-2 font-display text-2xl">{action.title}</h2>
            <p className="mt-2 text-sm leading-6 text-muted">{action.detail}</p>
          </Link>
        );
      })}
    </div>
  );
}

export function StudioWorkspace({ studioId }: { studioId: StudioId }) {
  const studio = getStudio(studioId);
  const [account, setAccount] = useState<Account | null>(null);
  const [accountError, setAccountError] = useState("");
  const [creations, setCreations] = useState<Creation[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [accountLoaded, setAccountLoaded] = useState(false);

  useEffect(() => {
    void fetchAccountDetailed()
      .then((result) => {
        setAccount(result.account);
        setAccountError(
          result.unavailable
            ? result.error || "Compte temporairement indisponible. Réessayez dans un instant."
            : "",
        );
      })
      .finally(() => setAccountLoaded(true));
    void fetchCreations()
      .then(setCreations)
      .catch(() => setCreations([]))
      .finally(() => setLoaded(true));
  }, []);

  if (!studio) {
    return <p className="text-sm text-muted">Studio introuvable.</p>;
  }

  if (!accountLoaded) {
    return <p className="text-sm text-muted">Chargement du studio…</p>;
  }

  if (!account) {
    return (
      <p className="text-sm text-warm" role="alert">
        {accountError || "Connectez-vous pour ouvrir ce studio."}
      </p>
    );
  }

  if (!studioUnlocked(account.plan, studio, account.isAdmin)) {
    return <LockedStudio studio={studio} />;
  }

  if (studio.id === "campaigns") return <CampaignBuilder />;
  if (studio.id === "design") return <DesignWorkspace />;
  if (studio.id === "plv") return <PlvWorkspace />;
  if (studio.id === "video") return <VideoStoryboard shopName={account?.shopName} />;
  if (studio.id === "calendar") {
    return (
      <div className="space-y-6">
        <section className="surface-card p-5 md:p-8">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-turquoise">
            Smart Marketing Calendar
          </p>
          <h1 className="page-title mt-1 font-display">Calendrier marketing</h1>
          <p className="mt-3 text-sm leading-6 text-muted">{studio.note}</p>
        </section>
        <CalendarWorkspace />
      </div>
    );
  }

  const actions = SOCIAL_ACTIONS;
  const recent = creations.slice(0, 4);

  return (
    <div className="space-y-6">
      <section className="surface-card p-5 md:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-turquoise">{studio.menu}</p>
        <h1 className="page-title mt-1 font-display">{studio.title}</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-muted">{studio.summary}</p>
        <p className="mt-3 text-sm leading-6 text-muted">{studio.note}</p>
        {account?.previewSimulation ? (
          <p className="mt-3 text-sm text-warm">
            Preview : simulations uniquement. Aucun appel IA réel, aucun crédit débité.
          </p>
        ) : null}
      </section>

      <ActionGrid actions={actions} account={account} />

      {studio.id === "social" ? (
        <section>
          <h2 className="font-display text-2xl">Textes d&apos;accompagnement</h2>
          <p className="mt-2 text-sm text-muted">
            Ces générateurs restent disponibles, en second plan des créations visuelles.
          </p>
          <div className="mt-4">
            <ActionGrid actions={SOCIAL_SECONDARY} account={account} />
          </div>
        </section>
      ) : null}

      <section className="surface-card p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-2xl">Aperçu bibliothèque</h2>
          <Link href="/creations" className="text-sm font-semibold text-electric">
            Tout voir →
          </Link>
        </div>
        {!loaded ? (
          <p className="mt-4 text-sm text-muted">Chargement de l&apos;historique…</p>
        ) : recent.length === 0 ? (
          <p className="mt-4 text-sm text-muted">Aucune création correspondante pour le moment.</p>
        ) : (
          <ul className="mt-4 grid gap-3 md:grid-cols-2">
            {recent.map((item) => (
              <li key={item.id} className="rounded-2xl border border-line bg-white/5 p-4">
                <p className="text-xs uppercase tracking-[0.14em] text-muted">{item.tool}</p>
                <p className="mt-1 font-semibold">{item.title}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
