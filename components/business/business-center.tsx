"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchAccountDetailed, type Account } from "@/lib/account";
import { getStudio, studioUnlocked } from "@/lib/studios";
import { LockedStudio } from "@/components/studio/locked-studio";

const LINKS = [
  { href: "/etablissements", title: "Établissements", detail: "En développement. Les API d'organisation restent indisponibles sans client administratif serveur." },
  { href: "/parametres/equipe", title: "Collaborateurs et rôles", detail: "En développement. Invitations et rôles ne sont pas opérationnels sur cette bêta isolée." },
  { href: "/marketing", title: "Campagnes d'équipe", detail: "En développement. Le suivi partagé n'est pas encore disponible." },
  { href: "/studio/calendar", title: "Calendrier du compte", detail: "Planning Pro / Business du compte connecté. Ce n'est pas un calendrier d'équipe." },
  { href: "/creations", title: "Bibliothèque du compte", detail: "Créations du compte connecté, filtrables. Pas de bibliothèque d'organisation." },
  { href: "/intelligence", title: "Vue d'activité", detail: "Volumes réels uniquement." },
];

export function BusinessCenter() {
  const studio = getStudio("business")!;
  const [account, setAccount] = useState<Account | null>(null);
  const [accountError, setAccountError] = useState("");
  const [loaded, setLoaded] = useState(false);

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
      .finally(() => setLoaded(true));
  }, []);

  if (!loaded) return <p className="text-sm text-muted">Chargement de l&apos;espace Business…</p>;
  if (!account) {
    return (
      <p className="text-sm text-warm" role="alert">
        {accountError || "Connectez-vous pour ouvrir Business Center."}
      </p>
    );
  }
  if (!studioUnlocked(account.plan, studio, account.isAdmin)) {
    return <LockedStudio studio={studio} />;
  }

  return (
    <div className="space-y-6">
      <section className="surface-card p-5 md:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-turquoise">Business Center</p>
        <h1 className="page-title mt-1 font-display">Espace Business — en développement</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-muted">{studio.note}</p>
        <p className="mt-3 text-sm leading-6 text-muted">
          La validation des créations se fait aujourd&apos;hui par relecture humaine dans la
          bibliothèque. Aucun workflow fictif n&apos;est affiché.
        </p>
      </section>
      <section className="grid gap-4 md:grid-cols-2">
        {LINKS.map((item) => (
          <Link key={item.href} href={item.href} className="surface-card surface-card-hover p-5">
            <h2 className="font-display text-2xl">{item.title}</h2>
            <p className="mt-2 text-sm leading-6 text-muted">{item.detail}</p>
          </Link>
        ))}
      </section>
    </div>
  );
}
