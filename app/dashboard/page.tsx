"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { fetchAccount, fetchCreations, type Account, type Creation } from "@/lib/account";
import { getPlan, listedTools, planName } from "@/lib/catalog";

const news = [
  "Instagram et Facebook sont désormais deux outils distincts.",
  "Le mode démo permet de tester sans appeler OpenAI.",
  "Les limites d'abonnement sont vérifiées sur le serveur.",
];

export default function Dashboard() {
  const [account, setAccount] = useState<Account | null>(null);
  const [creations, setCreations] = useState<Creation[]>([]);

  useEffect(() => {
    fetchAccount().then(setAccount);
    fetchCreations().then(setCreations).catch(() => setCreations([]));
  }, []);

  const plan = getPlan(account?.plan ?? "free");
  const ratio = account ? Math.min(100, Math.round((account.used / account.limit) * 100)) : 0;

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-gold">Tableau de bord</p>
            <h1 className="mt-2 font-display text-4xl tracking-tight md:text-5xl">
              {account ? `Bonjour, ${account.name}` : "Votre espace"}
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-muted">
              {account
                ? `Offre ${planName(account.plan)} · ${account.remaining} générations restantes ce mois-ci.`
                : "Offre Free."}
            </p>
          </div>
          <Link
            href="/outils/instagram"
            className="rounded-full bg-pine px-5 py-3 text-sm font-semibold text-white transition hover:bg-pine-deep"
          >
            Nouvelle publication
          </Link>
        </header>

        <section className="mt-8 grid gap-4 md:grid-cols-3">
          <article className="rounded-3xl border border-line bg-card p-6 md:col-span-2">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-medium">Générations ce mois-ci</h2>
              <span className="text-sm text-muted">
                {account
                  ? `${account.used} ${account.used > 1 ? "utilisées" : "utilisée"} · ${account.remaining} ${account.remaining > 1 ? "restantes" : "restante"}`
                  : "—"}
              </span>
            </div>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-sand">
              <div className="h-full rounded-full bg-pine transition-all" style={{ width: `${ratio}%` }} />
            </div>
            <p className="mt-4 text-sm text-muted">
              Offre {plan.name}. {account?.mode === "live" ? "Mode réel : l'API OpenAI est appelée." : "Mode démo : aucun appel OpenAI."}
            </p>
          </article>
          <article className="rounded-3xl bg-pine p-6 text-white">
            <p className="text-xs uppercase tracking-[0.16em] text-white/70">Accès rapide</p>
            <div className="mt-4 flex flex-col gap-2 text-sm">
              <Link href="/outils/descriptions" className="rounded-2xl bg-white/10 px-3 py-2 hover:bg-white/15">
                Décrire un produit
              </Link>
              <Link href="/outils/promotions" className="rounded-2xl bg-white/10 px-3 py-2 hover:bg-white/15">
                Préparer une promotion
              </Link>
              <Link href="/parametres" className="rounded-2xl bg-white/10 px-3 py-2 hover:bg-white/15">
                Paramètres du compte
              </Link>
            </div>
          </article>
        </section>

        <section className="mt-10">
          <h2 className="font-display text-3xl">Vos outils</h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {listedTools().map((tool) => (
              <Link
                key={tool.slug}
                href={`/outils/${tool.slug}`}
                className="rounded-3xl border border-line bg-card p-6 transition duration-300 hover:-translate-y-0.5 hover:border-pine/30"
              >
                <p className="text-xs uppercase tracking-[0.16em] text-gold">
                  {tool.minPlan === "free" ? "Inclus" : tool.minPlan === "premium" ? "Premium" : "Pro"}
                </p>
                <h3 className="mt-3 font-display text-2xl">{tool.menu}</h3>
                <p className="mt-2 text-sm leading-6 text-muted">{tool.summary}</p>
              </Link>
            ))}
          </div>
        </section>

        <section className="mt-10 grid gap-4 lg:grid-cols-[1.4fr_0.8fr]">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="font-display text-3xl">Créations récentes</h2>
              <Link href="/creations" className="text-sm text-pine">
                Tout voir
              </Link>
            </div>
            {creations.length === 0 ? (
              <p className="mt-4 rounded-3xl border border-dashed border-line px-6 py-8 text-sm text-muted">
                Vos textes restent associés à votre compte, même après la fermeture du navigateur.
              </p>
            ) : (
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                {creations.slice(0, 4).map((creation) => (
                  <article key={creation.id} className="rounded-3xl border border-line bg-card p-5">
                    <p className="text-xs uppercase tracking-[0.14em] text-gold">
                      {creation.demo ? "Démonstration" : creation.tool}
                    </p>
                    <h3 className="mt-2 font-medium">{creation.title}</h3>
                    <p className="mt-2 line-clamp-4 text-sm leading-6 text-muted">{creation.content}</p>
                  </article>
                ))}
              </div>
            )}
          </div>
          <aside className="rounded-3xl border border-line bg-card p-6">
            <h2 className="font-display text-2xl">Nouveautés</h2>
            <ul className="mt-4 space-y-3 text-sm leading-6 text-muted">
              {news.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </aside>
        </section>
      </div>
    </AppShell>
  );
}
