"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { ToolIcon } from "@/components/tool-icon";
import { fetchAccount, fetchCreations, type Account, type Creation } from "@/lib/account";
import { isToolOperational } from "@/lib/billing/plan-access";
import { getPlan, getTool, listedTools, minPlanLabel, planAllows, planName } from "@/lib/catalog";

function quotaPercent(used: number, limit: number) {
  if (limit <= 0) return 0;
  return Math.min(100, Math.round((used / limit) * 100));
}

function buildSuggestions(account: Account | null, creations: Creation[]) {
  const tips: string[] = [];
  if (!account) return tips;

  const imagesRemaining = account.quotas?.images.remaining ?? 0;
  const textRemaining = account.quotas?.text.remaining ?? account.remaining;
  const usedTools = new Set(creations.map((item) => item.tool));

  if (imagesRemaining > 0 && isToolOperational("visuels") && planAllows(account.plan, "premium")) {
    tips.push(`Il vous reste ${imagesRemaining} visuel${imagesRemaining > 1 ? "s" : ""} ce mois-ci — testez Visuels IA.`);
  }
  if (textRemaining > 0 && !usedTools.has("promotions") && planAllows(account.plan, "premium")) {
    tips.push("Aucune promotion générée récemment : préparez une offre pour le week-end.");
  }
  if (textRemaining > 0 && !usedTools.has("instagram")) {
    tips.push("Lancez une publication Instagram pour alimenter votre fil.");
  }
  if (
    textRemaining > 0 &&
    planAllows(account.plan, "premium") &&
    isToolOperational("avis") &&
    !usedTools.has("avis")
  ) {
    tips.push("Répondez plus vite aux avis clients avec l'Assistant Avis IA (Premium).");
  }
  if (planAllows(account.plan, "pro") && isToolOperational("calendrier") && !usedTools.has("calendrier")) {
    tips.push("Planifiez 30 jours avec le calendrier marketing IA (Pro).");
  }
  if (account.mode === "demo" && !account.isAdmin) {
    tips.push("Vous êtes en mode démo : passez en mode réel dans Paramètres pour OpenAI.");
  }
  if (tips.length === 0) {
    tips.push("Continuez sur vos outils débloqués — les suggestions s'adaptent à votre activité réelle.");
  }
  return tips.slice(0, 4);
}

export default function Dashboard() {
  const [account, setAccount] = useState<Account | null>(null);
  const [creations, setCreations] = useState<Creation[]>([]);

  useEffect(() => {
    fetchAccount().then(setAccount);
    fetchCreations().then(setCreations).catch(() => setCreations([]));
  }, []);

  const plan = getPlan(account?.plan ?? "free");
  const textUsed = account?.quotas?.text.used ?? account?.used ?? 0;
  const textLimit = account?.quotas?.text.limit ?? account?.limit ?? 0;
  const imageUsed = account?.quotas?.images.used ?? 0;
  const imageLimit = account?.quotas?.images.limit ?? 0;
  const videoUsed = account?.quotas?.videos.used ?? 0;
  const videoLimit = account?.quotas?.videos.limit ?? 0;

  const suggestions = useMemo(() => buildSuggestions(account, creations), [account, creations]);
  const recentActivity = creations.slice(0, 6);
  const quickTools = listedTools()
    .filter((tool) => {
      if (!account) return isToolOperational(tool.slug);
      if (account.isAdmin) return isToolOperational(tool.slug);
      return planAllows(account.plan, tool.minPlan) && isToolOperational(tool.slug);
    })
    .slice(0, 4);

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl">
        <header className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-turquoise">Tableau de bord</p>
            <h1 className="page-title mt-2 font-display tracking-tight">
              {account ? (
                <>
                  Bonjour, <span className="gradient-text">{account.name}</span>
                </>
              ) : (
                "Votre espace"
              )}
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-muted">
              {account
                ? account.isAdmin
                  ? `Mode test administrateur · quotas texte ${textUsed}/${textLimit} · images ${imageUsed}/${imageLimit}.`
                  : `Offre ${planName(account.plan)} · suivi réel de vos quotas et créations.`
                : "Chargement de votre offre…"}
            </p>
          </div>
          <div className="mobile-actions w-full lg:w-auto">
            <Link href="/outils/instagram" className="btn-primary w-full sm:w-auto">
              Nouvelle publication
            </Link>
            <Link href="/outils/visuels" className="btn-secondary w-full sm:w-auto">
              Créer un visuel
            </Link>
            <Link href="/outils/plv" className="btn-secondary w-full sm:w-auto">
              Affiches & PLV
            </Link>
            <Link href="/outils/avis" className="btn-secondary w-full sm:w-auto">
              Avis clients
            </Link>
          </div>
        </header>

        <section className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {[
            { label: "Texte", used: textUsed, limit: textLimit, hint: "générations" },
            { label: "Images", used: imageUsed, limit: imageLimit, hint: "visuels" },
            { label: "Vidéos", used: videoUsed, limit: videoLimit, hint: "clips" },
          ].map((quota) => (
            <article key={quota.label} className="surface-card rise p-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-sm font-semibold">{quota.label}</h2>
                <span className="badge-glow rounded-full px-3 py-1 text-xs font-semibold text-electric">
                  {account ? `${quota.used} / ${quota.limit}` : "—"}
                </span>
              </div>
              <div className="quota-bar mt-4">
                <span style={{ width: `${quotaPercent(quota.used, quota.limit)}%` }} />
              </div>
              <p className="mt-3 text-xs text-muted">
                {quota.limit <= 0
                  ? `Aucun quota ${quota.hint} sur cette offre.`
                  : `${Math.max(0, quota.limit - quota.used)} restant${quota.limit - quota.used > 1 ? "s" : ""} ce mois-ci.`}
              </p>
            </article>
          ))}

          <article className="surface-card rise p-5" style={{ animationDelay: "60ms" }}>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-violet">
              {account?.isAdmin ? "Accès test" : "Abonnement"}
            </p>
            <p className="mt-3 font-display text-3xl">{account?.isAdmin ? "Admin" : plan.name}</p>
            <p className="mt-2 text-sm text-muted">
              {account?.isAdmin ? "Quota de test séparé" : `${plan.price}${plan.period}`}
            </p>
            <Link href="/tarifs" className="mt-4 inline-block text-sm font-semibold text-electric">
              Gérer l&apos;offre →
            </Link>
          </article>
        </section>

        <section className="mt-8 grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
          <article className="surface-card p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-2xl">Accès rapide</h2>
              <span className="text-xs text-muted">Outils débloqués</span>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {quickTools.map((tool) => (
                <Link
                  key={tool.slug}
                  href={`/outils/${tool.slug}`}
                  className="flex items-center gap-3 rounded-2xl border border-line bg-white/5 px-4 py-3 transition hover:border-electric/40 hover:bg-white/10"
                >
                  <ToolIcon slug={tool.slug} size="sm" />
                  <span className="text-sm font-semibold">{tool.menu}</span>
                </Link>
              ))}
              {quickTools.length === 0 && (
                <p className="text-sm text-muted sm:col-span-2">Aucun outil opérationnel sur votre offre actuelle.</p>
              )}
            </div>
          </article>

          <article className="mesh-panel rounded-[1.5rem] border border-line p-6">
            <h2 className="font-display text-2xl">Suggestions marketing</h2>
            <ul className="mt-4 space-y-3 text-sm leading-6 text-muted">
              {suggestions.map((tip) => (
                <li key={tip} className="flex gap-3">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-turquoise" />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </article>
        </section>

        <section className="mt-8 grid gap-4 lg:grid-cols-[1.35fr_0.65fr]">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="font-display text-3xl">Créations récentes</h2>
              <Link href="/creations" className="text-sm font-semibold text-electric">
                Tout voir
              </Link>
            </div>
            {creations.length === 0 ? (
              <p className="mt-4 rounded-[1.5rem] border border-dashed border-line bg-white/5 px-6 py-10 text-sm text-muted">
                Aucune création pour le moment. Lancez une génération pour alimenter cet historique.
              </p>
            ) : (
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                {creations.slice(0, 4).map((creation) => {
                  const isImage = creation.kind === "image" || Boolean(creation.imageUrl);
                  return (
                    <article key={creation.id} className="surface-card surface-card-hover p-5">
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-violet">
                        {getTool(creation.tool)?.menu ?? creation.tool}
                        {creation.demo ? " · Démo" : ""}
                        {isImage ? " · Visuel" : ""}
                      </p>
                      <h3 className="mt-2 font-semibold">{creation.title}</h3>
                      {isImage && creation.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={creation.imageUrl}
                          alt={creation.title}
                          className="mt-3 max-h-36 w-full rounded-xl object-cover"
                        />
                      ) : (
                        <p className="mt-2 line-clamp-4 text-sm leading-6 text-muted">{creation.content}</p>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>

          <aside className="space-y-4">
            <div className="surface-card p-6">
              <h2 className="font-display text-2xl">Activité récente</h2>
              {recentActivity.length === 0 ? (
                <p className="mt-4 text-sm text-muted">Pas encore d&apos;activité enregistrée.</p>
              ) : (
                <ul className="mt-4 space-y-3">
                  {recentActivity.map((item) => (
                    <li key={item.id} className="rounded-2xl border border-line bg-white/5 px-3 py-2.5">
                      <p className="text-sm font-medium">{item.title}</p>
                      <p className="mt-1 text-[11px] text-muted">
                        {getTool(item.tool)?.menu ?? item.tool}
                        {" · "}
                        {new Date(item.createdAt).toLocaleString("fr-FR", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="surface-card p-6">
              <h2 className="font-display text-2xl">Campagnes en cours</h2>
              <p className="mt-3 text-sm leading-6 text-muted">
                Aucune campagne active pour l&apos;instant. Utilisez le calendrier éditorial (Pro) pour préparer une
                semaine de contenus — aucune statistique fictive n&apos;est affichée ici.
              </p>
              {account && planAllows(account.plan, "pro") ? (
                <Link href="/outils/calendrier" className="mt-4 inline-block text-sm font-semibold text-electric">
                  Ouvrir le calendrier →
                </Link>
              ) : (
                <Link href="/tarifs" className="mt-4 inline-block text-sm font-semibold text-electric">
                  Voir l&apos;offre Pro →
                </Link>
              )}
            </div>
          </aside>
        </section>

        <section className="mt-10">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-3xl">Tous les outils</h2>
              <p className="mt-2 text-sm text-muted">Accès selon votre abonnement et l&apos;état opérationnel.</p>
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
                    unlocked ? "" : "opacity-85"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <ToolIcon slug={tool.slug} />
                    <span className="badge-glow rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-violet">
                      {badge}
                    </span>
                  </div>
                  <h3 className="mt-4 font-display text-2xl">{tool.menu}</h3>
                  <p className="mt-2 flex-1 text-sm leading-6 text-muted">{tool.summary}</p>
                  <span className="mt-4 text-sm font-semibold text-electric transition group-hover:translate-x-1">
                    {unlocked ? "Ouvrir →" : "Découvrir →"}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
