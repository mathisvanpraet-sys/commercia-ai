"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { ToolIcon } from "@/components/tool-icon";
import { fetchAccount, fetchCreations, type Account, type Creation } from "@/lib/account";
import { isToolOperational } from "@/lib/billing/plan-access";
import { getPlan, listedTools, minPlanLabel, planAllows, planName } from "@/lib/catalog";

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
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-warm">Tableau de bord</p>
            <h1 className="mt-2 font-display text-4xl tracking-tight md:text-5xl">
              {account ? `Bonjour, ${account.name}` : "Votre espace"}
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-muted">
              {account
                ? account.isAdmin
                  ? `Mode test administrateur · ${account.used} / ${account.limit} utilisées · ${account.remaining} restante${account.remaining > 1 ? "s" : ""} · mode réel · tous les outils débloqués.`
                  : `Offre ${planName(account.plan)} · ${account.used} / ${account.limit} utilisées · ${account.remaining} restante${account.remaining > 1 ? "s" : ""} ce mois-ci.`
                : "Chargement de votre offre…"}
            </p>
          </div>
          <Link href="/outils/instagram" className="btn-primary">
            Nouvelle publication
          </Link>
        </header>

        <section className="mt-8 grid gap-4 md:grid-cols-4">
          <article className="surface-card p-6 md:col-span-2">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-semibold">Générations ce mois-ci</h2>
              <span className="rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent-deep">
                {account ? `${account.used} / ${account.limit}` : "—"}
              </span>
            </div>
            <div className="mt-5 h-3 overflow-hidden rounded-full bg-sand">
              <div
                className="h-full rounded-full bg-gradient-to-r from-accent to-accent-deep transition-all"
                style={{ width: `${ratio}%` }}
              />
            </div>
            <p className="mt-4 text-sm text-muted">
              {account
                ? account.isAdmin
                  ? `${account.remaining} restante${account.remaining > 1 ? "s" : ""} · mode réel (test admin)`
                  : `${account.remaining} restante${account.remaining > 1 ? "s" : ""} · mode ${account.mode === "live" ? "réel" : "démo"}`
                : "Les quotas s'affichent dès la connexion."}
            </p>
          </article>

          <article className="surface-card overflow-hidden p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-warm">
              {account?.isAdmin ? "Accès test" : "Abonnement"}
            </p>
            <p className="mt-3 font-display text-3xl">{account?.isAdmin ? "Admin" : plan.name}</p>
            <p className="mt-2 text-sm text-muted">
              {account?.isAdmin
                ? "Quota de test séparé · sans paiement"
                : `${plan.price}${plan.period}`}
            </p>
            <Link href="/tarifs" className="mt-4 inline-block text-sm font-semibold text-accent">
              Voir les offres →
            </Link>
          </article>

          <article className="rounded-[1.5rem] bg-gradient-to-br from-accent to-accent-deep p-6 text-white shadow-[0_20px_40px_rgba(15,118,110,0.25)]">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-white/70">Accès rapide</p>
            <div className="mt-4 flex flex-col gap-2 text-sm">
              <Link href="/outils/descriptions" className="rounded-2xl bg-white/10 px-3 py-2 transition hover:bg-white/15">
                Décrire un produit
              </Link>
              <Link href="/outils/promotions" className="rounded-2xl bg-white/10 px-3 py-2 transition hover:bg-white/15">
                Préparer une promotion
              </Link>
              <Link href="/parametres" className="rounded-2xl bg-white/10 px-3 py-2 transition hover:bg-white/15">
                Paramètres du compte
              </Link>
            </div>
          </article>
        </section>

        <section className="mt-10">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-3xl">Vos outils</h2>
              <p className="mt-2 text-sm text-muted">Choisissez un canal et lancez une génération.</p>
            </div>
          </div>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {listedTools().map((tool) => {
              const planOk =
                !account || account.isAdmin || planAllows(account.plan, tool.minPlan);
              const opsOk = account?.isAdmin || isToolOperational(tool.slug);
              const unlocked = planOk && opsOk;
              const badge = !planOk
                ? `Verrouillé · ${minPlanLabel(tool.minPlan)}`
                : !opsOk
                  ? "Bientôt"
                  : minPlanLabel(tool.minPlan);
              return (
                <Link
                  key={tool.slug}
                  href={`/outils/${tool.slug}`}
                  className={`group surface-card surface-card-hover flex flex-col p-6 ${
                    unlocked ? "" : "opacity-90"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <ToolIcon slug={tool.slug} />
                    <span className="rounded-full bg-warm-soft px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-warm">
                      {badge}
                    </span>
                  </div>
                  <h3 className="mt-4 font-display text-2xl">{tool.menu}</h3>
                  <p className="mt-2 flex-1 text-sm leading-6 text-muted">{tool.summary}</p>
                  <span className="mt-4 text-sm font-semibold text-accent transition group-hover:translate-x-1">
                    {unlocked ? "Ouvrir →" : "Découvrir →"}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>

        <section className="mt-10 grid gap-4 lg:grid-cols-[1.4fr_0.8fr]">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="font-display text-3xl">Créations récentes</h2>
              <Link href="/creations" className="text-sm font-semibold text-accent">
                Tout voir
              </Link>
            </div>
            {creations.length === 0 ? (
              <p className="mt-4 rounded-[1.5rem] border border-dashed border-line bg-white/60 px-6 py-10 text-sm text-muted">
                Vos textes restent associés à votre compte. Lancez une première génération pour les voir ici.
              </p>
            ) : (
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                {creations.slice(0, 4).map((creation) => (
                  <article key={creation.id} className="surface-card p-5">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-warm">
                      {creation.demo ? "Démonstration" : creation.tool}
                    </p>
                    <h3 className="mt-2 font-semibold">{creation.title}</h3>
                    <p className="mt-2 line-clamp-4 text-sm leading-6 text-muted">{creation.content}</p>
                  </article>
                ))}
              </div>
            )}
          </div>
          <aside className="surface-card p-6">
            <h2 className="font-display text-2xl">Nouveautés</h2>
            <ul className="mt-4 space-y-3 text-sm leading-6 text-muted">
              {news.map((item) => (
                <li key={item} className="flex gap-3">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </aside>
        </section>
      </div>
    </AppShell>
  );
}
