"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/app-shell";
import {
  fetchAccountDetailed,
  fetchCreations,
  openBillingPortal,
  type Account,
  type Creation,
} from "@/lib/account";
import { isToolOperational } from "@/lib/billing/plan-access";
import { getPlan, getTool, planAllows, planName } from "@/lib/catalog";
import { STUDIOS } from "@/lib/studios";
import { StudioCard } from "@/components/studio/studio-card";

function quotaPercent(used: number, limit: number) {
  if (limit <= 0) return 0;
  return Math.min(100, Math.round((used / limit) * 100));
}

function buildSuggestions(account: Account | null, creations: Creation[]) {
  const tips: Array<{ text: string; href?: string }> = [];
  if (!account) return tips;

  const imagesRemaining = account.quotas?.images.remaining ?? 0;
  const textRemaining = account.quotas?.text.remaining ?? account.remaining;
  const usedTools = new Set(creations.map((item) => item.tool));

  if (imagesRemaining > 0 && isToolOperational("visuels") && planAllows(account.plan, "premium")) {
    tips.push({
      text: `Il vous reste ${imagesRemaining} visuel${imagesRemaining > 1 ? "s" : ""} ce mois-ci.`,
      href: "/outils/visuels",
    });
  }
  if (textRemaining > 0 && !usedTools.has("promotions") && planAllows(account.plan, "premium")) {
    tips.push({ text: "Préparez une offre promotionnelle pour le week-end.", href: "/outils/promotions" });
  }
  if (textRemaining > 0 && !usedTools.has("instagram")) {
    tips.push({
      text: "Ouvrez Social Studio pour préparer une publication (aucune publication automatique).",
      href: "/studio/social",
    });
  }
  if (
    textRemaining > 0 &&
    planAllows(account.plan, "premium") &&
    isToolOperational("avis") &&
    !usedTools.has("avis")
  ) {
    tips.push({ text: "Répondez plus vite aux avis clients (Premium).", href: "/outils/avis" });
  }
  if (planAllows(account.plan, "pro") && isToolOperational("calendrier") && !usedTools.has("calendrier")) {
    tips.push({ text: "Planifiez 30 jours avec le calendrier marketing (Pro).", href: "/studio/calendar" });
  }
  if (account.previewSimulation) {
    tips.push({
      text: "Preview : simulations uniquement. Aucun appel IA réel, aucun crédit débité, aucun paiement demandé.",
      href: "/aide",
    });
  } else if (account.mode === "demo" && !account.isAdmin) {
    tips.push({
      text: "Mode démo : textes d'exemple sans OpenAI et sans débit de crédits. Passez en mode réel dans Paramètres.",
      href: "/parametres",
    });
  }
  if (tips.length === 0) {
    tips.push({ text: "Continuez sur vos outils débloqués — les suggestions s'adaptent à votre activité." });
  }
  return tips.slice(0, 4);
}

export default function Dashboard() {
  const router = useRouter();
  const [account, setAccount] = useState<Account | null>(null);
  const [accountLoading, setAccountLoading] = useState(true);
  const [accountUnavailable, setAccountUnavailable] = useState(false);
  const [creations, setCreations] = useState<Creation[]>([]);
  const [creationsLoaded, setCreationsLoaded] = useState(false);
  const [portalBusy, setPortalBusy] = useState(false);
  const [portalError, setPortalError] = useState("");

  useEffect(() => {
    let active = true;
    fetchAccountDetailed()
      .then((result) => {
        if (!active) return;
        setAccount(result.account);
        setAccountUnavailable(Boolean(result.unavailable));
      })
      .finally(() => {
        if (active) setAccountLoading(false);
      });
    fetchCreations()
      .then((items) => {
        if (!active) return;
        setCreations(items);
      })
      .catch(() => {
        if (active) setCreations([]);
      })
      .finally(() => {
        if (active) setCreationsLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const plan = getPlan(account?.plan ?? "free");
  const textUsed = account?.quotas?.text.used ?? account?.used ?? 0;
  const textLimit = account?.quotas?.text.limit ?? account?.limit ?? 0;
  const imageUsed = account?.quotas?.images.used ?? 0;
  const imageLimit = account?.quotas?.images.limit ?? 0;
  const videoUsed = account?.quotas?.videos.used ?? 0;
  const videoLimit = account?.quotas?.videos.limit ?? 0;
  const canImages =
    Boolean(account?.isAdmin) || (account ? planAllows(account.plan, "premium") : false);

  const suggestions = useMemo(() => buildSuggestions(account, creations), [account, creations]);
  const recentActivity = creations.slice(0, 6);
  const favoriteStudios = STUDIOS.filter((studio) => studio.id !== "intelligence").slice(0, 6);

  const shopLabel = account?.shopName?.trim() || account?.name || "votre commerce";

  async function manageSubscription() {
    if (account?.previewSimulation) {
      router.push("/tarifs");
      return;
    }
    if (!account?.billing?.hasCustomer) {
      router.push("/tarifs");
      return;
    }
    setPortalError("");
    setPortalBusy(true);
    try {
      const url = await openBillingPortal();
      window.location.assign(url);
    } catch (cause) {
      setPortalError(cause instanceof Error ? cause.message : "Portail indisponible.");
      setPortalBusy(false);
    }
  }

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
                  ? `Mode test administrateur · ${shopLabel}.`
                  : `Bienvenue dans l'espace de ${shopLabel}. Offre ${planName(account.plan)} · quotas du mois en cours.`
                : accountLoading
                  ? "Chargement de votre offre…"
                  : accountUnavailable
                    ? "Compte temporairement indisponible. Réessayez dans un instant."
                    : "Connectez-vous pour voir votre offre."}
            </p>
          </div>
          <div className="mobile-actions w-full lg:w-auto">
            <Link href="/studio/social" className="btn-primary w-full sm:w-auto">
              Ouvrir Social Studio
            </Link>
            {canImages ? (
              <>
                <Link href="/studio/design" className="btn-secondary w-full sm:w-auto">
                  Design Studio
                </Link>
                <Link href="/studio/plv" className="btn-secondary w-full sm:w-auto">
                  PLV Studio
                </Link>
              </>
            ) : (
              <>
                <Link href="/studio/design" className="btn-secondary w-full sm:w-auto">
                  Découvrir les visuels
                </Link>
                <Link href="/tarifs" className="btn-secondary w-full sm:w-auto">
                  Voir Premium
                </Link>
              </>
            )}
            {!account ? null : account.previewSimulation ? (
              <Link href="/tarifs" className="btn-secondary w-full sm:w-auto">
                Voir les formules
              </Link>
            ) : (
              <button
                type="button"
                onClick={manageSubscription}
                disabled={portalBusy}
                className="btn-secondary w-full sm:w-auto disabled:opacity-60"
              >
                {portalBusy ? "Ouverture…" : "Gérer l'abonnement"}
              </button>
            )}
            {account && (account.isAdmin || planAllows(account.plan, "business")) ? (
              <>
                <Link href="/etablissements" className="btn-secondary w-full sm:w-auto">
                  Établissements
                </Link>
                <Link href="/parametres/equipe" className="btn-secondary w-full sm:w-auto">
                  Équipe
                </Link>
                <Link href="/business" className="btn-secondary w-full sm:w-auto">
                  Business Center
                </Link>
              </>
            ) : null}
          </div>
        </header>
        {portalError && (
          <p className="mt-3 text-sm text-warm" role="alert">
            {portalError}
          </p>
        )}

        {account && creationsLoaded && creations.length === 0 ? (
          <section className="mt-8 rounded-[1.5rem] border border-accent/30 bg-accent-soft/40 p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">Première création</p>
            <h2 className="mt-2 font-display text-3xl tracking-tight">Votre première création en 3 étapes</h2>
            <ol className="mt-4 space-y-3 text-sm leading-6 text-ink">
              <li>
                <strong>1.</strong> Indiquez le nom de votre commerce dans{" "}
                <Link href="/parametres" className="font-semibold text-electric">
                  Paramètres
                </Link>{" "}
                (optionnel, mais plus clair).
              </li>
              <li>
                <strong>2.</strong> Ouvrez Social Studio, puis un visuel ou un texte d&apos;accompagnement.
                Les générateurs texte restent disponibles, en second plan.
              </li>
              <li>
                <strong>3.</strong> Relisez le résultat, puis retrouvez-le dans{" "}
                <Link href="/creations" className="font-semibold text-electric">
                  la bibliothèque
                </Link>
                .
              </li>
            </ol>
            <p className="mt-4 text-sm leading-6 text-muted">
              {account?.previewSimulation
                ? `Offre Free : ${textLimit || 5} textes ce mois-ci et 0 image. Sur Preview, les simulations n'appellent pas d'IA réelle et ne débitent pas les quotas. Les visuels restent une offre Premium. Les vidéos IA et Shopify ne sont pas disponibles.`
                : `Offre Free : ${textLimit || 5} textes ce mois-ci et 0 image. Le mode démo (Paramètres) permet d'essayer les textes sans consommer de crédit. Les visuels restent une offre Premium. Les vidéos IA et Shopify ne sont pas disponibles.`}
            </p>
            <div className="mt-5 flex flex-col gap-3 sm:flex-row">
              <Link href="/studio/social" className="btn-primary w-full sm:w-auto">
                Ouvrir Social Studio
              </Link>
              <Link href="/outils/instagram" className="btn-secondary w-full sm:w-auto">
                Texte Instagram
              </Link>
              <Link href="/parametres" className="btn-secondary w-full sm:w-auto">
                Vérifier le mode démo
              </Link>
            </div>
          </section>
        ) : null}

        <section className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {[
            { label: "Texte", used: textUsed, limit: textLimit, hint: "générations", operational: true },
            { label: "Images", used: imageUsed, limit: imageLimit, hint: "visuels", operational: true },
            {
              label: "Vidéos",
              used: videoUsed,
              limit: videoLimit,
              hint: "clips",
              operational: isToolOperational("videos"),
            },
          ].map((quota) => (
            <article key={quota.label} className="surface-card rise p-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-sm font-semibold">{quota.label}</h2>
                <span className="badge-glow rounded-full px-3 py-1 text-xs font-semibold text-electric">
                  {!quota.operational
                    ? "Indisponible"
                    : account
                      ? `${quota.used} / ${quota.limit}`
                      : "—"}
                </span>
              </div>
              <div className="quota-bar mt-4">
                <span
                  style={{
                    width: `${quota.operational ? quotaPercent(quota.used, quota.limit) : 0}%`,
                  }}
                />
              </div>
              <p className="mt-3 text-xs text-muted">
                {accountLoading
                  ? "Chargement des quotas…"
                  : !account
                    ? "Connectez-vous pour voir vos quotas."
                    : !quota.operational
                      ? "Génération vidéo en préparation — aucun rendu disponible pour l'instant."
                      : quota.limit <= 0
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
            <div className="mt-4 flex flex-wrap gap-3">
              <Link href="/tarifs" className="text-sm font-semibold text-electric">
                Voir les offres →
              </Link>
              {account?.billing?.hasCustomer && !account.previewSimulation && (
                <button
                  type="button"
                  onClick={manageSubscription}
                  disabled={portalBusy}
                  className="text-sm font-semibold text-turquoise disabled:opacity-60"
                >
                  Portail Stripe →
                </button>
              )}
            </div>
          </article>
        </section>

        <section className="mt-8 grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
          <article className="surface-card p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-2xl">Studios</h2>
              <span className="text-xs text-muted">Accès rapides</span>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {favoriteStudios.map((studio) => (
                <Link
                  key={studio.id}
                  href={studio.href}
                  className="flex items-center gap-3 rounded-2xl border border-line bg-white/5 px-4 py-3 transition hover:border-electric/40 hover:bg-white/10"
                >
                  <span className="text-sm font-semibold">{studio.menu}</span>
                </Link>
              ))}
            </div>
          </article>

          <article className="mesh-panel rounded-[1.5rem] border border-line p-6">
            <h2 className="font-display text-2xl">Recommandations</h2>
            <ul className="mt-4 space-y-3 text-sm leading-6 text-muted">
              {suggestions.map((tip) => (
                <li key={tip.text} className="flex gap-3">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-turquoise" />
                  {tip.href ? (
                    <Link href={tip.href} className="text-ink transition hover:text-electric">
                      {tip.text}
                    </Link>
                  ) : (
                    <span>{tip.text}</span>
                  )}
                </li>
              ))}
            </ul>
            <div className="mt-5 rounded-2xl border border-line/80 bg-white/5 px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-turquoise">
                {canImages ? "Nouveauté" : "Offre Free"}
              </p>
              <p className="mt-2 text-sm text-muted">
                {canImages
                  ? "Design Studio et PLV Studio : formats réseaux, affiches et brief commerce enrichi."
                  : "Free : Social Studio, bibliothèque et 5 textes d'accompagnement. Visuels & PLV dès Premium."}
              </p>
              {!canImages && (
                <Link href="/tarifs" className="mt-2 inline-block text-sm font-semibold text-electric">
                  Voir Premium →
                </Link>
              )}
            </div>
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
            {!creationsLoaded ? (
              <p className="mt-4 rounded-[1.5rem] border border-dashed border-line bg-white/5 px-6 py-10 text-sm text-muted">
                Chargement de l&apos;historique…
              </p>
            ) : creations.length === 0 ? (
              <p className="mt-4 rounded-[1.5rem] border border-dashed border-line bg-white/5 px-6 py-10 text-sm text-muted">
                Aucune création pour le moment. Ouvrez Social Studio, préparez un visuel ou un texte d&apos;accompagnement, puis retrouvez-le ici.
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
              <h2 className="font-display text-2xl">Calendrier</h2>
              <p className="mt-3 text-sm leading-6 text-muted">
                Planifiez une semaine de contenus avec le calendrier éditorial (Pro). Aucune statistique fictive.
              </p>
              {account && planAllows(account.plan, "pro") ? (
                <Link href="/studio/calendar" className="mt-4 inline-block text-sm font-semibold text-electric">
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
              <h2 className="font-display text-3xl">Studios marketing</h2>
              <p className="mt-2 text-sm text-muted">
                Créez, organisez et suivez votre communication depuis un seul endroit.
              </p>
            </div>
          </div>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {STUDIOS.map((studio) => (
              <StudioCard
                key={studio.id}
                studio={studio}
                plan={account?.plan}
                isAdmin={account?.isAdmin}
              />
            ))}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
