"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  fetchAccount,
  fetchCreations,
  removeCreation,
  type Account,
  type Creation,
} from "@/lib/account";
import { orgFetch, readConfirmedOrganizationId } from "@/lib/org/org-api";
import { AVIS_FUTURE_CONNECTORS } from "@/lib/avis/connectors";
import { parseAvisContent } from "@/lib/avis/content";
import {
  AVIS_ASSIST_ACTIONS,
  AVIS_PLATFORMS,
  AVIS_SECTORS,
  AVIS_TONES,
  type AvisAnalysis,
  type AvisAssistAction,
  type AvisInput,
  type AvisResponseVariant,
  type AvisSentiment,
} from "@/lib/avis/types";
import { isToolOperational } from "@/lib/billing/plan-access";
import { minPlanLabel, planAllows, planName } from "@/lib/catalog";
import { readFavoriteIds, toggleFavoriteId } from "@/lib/creations/favorites";
import { PlanGate } from "@/components/plan-gate";
import { PREVIEW_SIMULATION_NOTICE, textCreditConsumedNotice } from "@/lib/preview-copy";
import { ToolIcon } from "@/components/tool-icon";
import { readActiveEstablishment } from "@/lib/org/establishment-context";

const inputClass = "field mt-2 text-sm";

const ASSIST_LABELS: Record<AvisAssistAction, string> = {
  improve: "Améliorer ma réponse",
  correct: "Corriger",
  shorten: "Raccourcir",
  warmer: "Plus chaleureux",
  more_professional: "Plus professionnel",
  dedupe: "Éviter les répétitions",
  adapt_sector: "Adapter au secteur",
  regenerate: "Nouvelle proposition",
  translate: "Traduire",
};

function emptyInput(shopName = ""): AvisInput {
  return {
    review: "",
    companyName: shopName,
    sector: AVIS_SECTORS[0],
    customerName: "",
    rating: "",
    platform: "Google",
    context: "",
    tone: "Professionnel",
  };
}

function sentimentLabel(sentiment: AvisSentiment) {
  if (sentiment === "positif") return "Positif";
  if (sentiment === "negatif") return "Négatif";
  return "Mitigé";
}

function sentimentTone(sentiment: AvisSentiment) {
  if (sentiment === "positif") return "text-emerald-300 bg-emerald-500/15 border-emerald-400/30";
  if (sentiment === "negatif") return "text-rose-200 bg-rose-500/15 border-rose-400/30";
  return "text-amber-200 bg-amber-500/15 border-amber-400/30";
}

type HistoryFilters = {
  query: string;
  sentiment: "all" | AvisSentiment;
  platform: string;
  date: string;
};

export function AvisWorkspace() {
  const [account, setAccount] = useState<Account | null>(null);
  const [accountLoaded, setAccountLoaded] = useState(false);
  const [input, setInput] = useState<AvisInput>(() => emptyInput());
  const [analysis, setAnalysis] = useState<AvisAnalysis | null>(null);
  const [responses, setResponses] = useState<AvisResponseVariant[]>([]);
  const [selectedId, setSelectedId] = useState<string>("professionnelle");
  const [editedResponse, setEditedResponse] = useState("");
  const [creationId, setCreationId] = useState<string | null>(null);
  const [history, setHistory] = useState<Creation[]>([]);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [filters, setFilters] = useState<HistoryFilters>({
    query: "",
    sentiment: "all",
    platform: "all",
    date: "",
  });
  const [loading, setLoading] = useState(false);
  const [assisting, setAssisting] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [copied, setCopied] = useState(false);
  const [assistProposal, setAssistProposal] = useState<{
    action: AvisAssistAction;
    text: string;
    notes: string;
  } | null>(null);
  const [translateLang, setTranslateLang] = useState("anglais");

  useEffect(() => {
    let active = true;
    Promise.all([fetchAccount(), fetchCreations("avis").catch(() => [])]).then(
      ([nextAccount, creations]) => {
        if (!active) return;
        setAccount(nextAccount);
        setHistory(creations);
        setFavorites(readFavoriteIds());
        if (nextAccount?.shopName) {
          setInput((current) => ({
            ...current,
            companyName: current.companyName || nextAccount.shopName,
          }));
        }
      },
    ).finally(() => {
      if (active) setAccountLoaded(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const lockedByPlan =
    Boolean(account) && !account!.isAdmin && !planAllows(account!.plan, "premium");
  const lockedByOps =
    Boolean(account) && !account!.isAdmin && !isToolOperational("avis");
  const formLocked = lockedByPlan || lockedByOps;

  const stats = useMemo(() => {
    let positive = 0;
    let negative = 0;
    let mixed = 0;
    let withEdited = 0;
    for (const creation of history) {
      const parsed = parseAvisContent(creation.content);
      if (!parsed) continue;
      if (parsed.analysis.sentiment === "positif") positive += 1;
      else if (parsed.analysis.sentiment === "negatif") negative += 1;
      else mixed += 1;
      if (parsed.editedResponse || parsed.responses.length > 0) withEdited += 1;
    }
    return {
      analyzed: history.length,
      generated: history.length,
      positive,
      negative,
      mixed,
      saved: withEdited,
    };
  }, [history]);

  const filteredHistory = useMemo(() => {
    return history.filter((creation) => {
      const parsed = parseAvisContent(creation.content);
      if (filters.query) {
        const hay = `${creation.title}\n${creation.content}`.toLowerCase();
        if (!hay.includes(filters.query.toLowerCase())) return false;
      }
      if (filters.sentiment !== "all") {
        if (!parsed || parsed.analysis.sentiment !== filters.sentiment) return false;
      }
      if (filters.platform !== "all") {
        if (!parsed || parsed.input.platform !== filters.platform) return false;
      }
      if (filters.date) {
        const day = creation.createdAt.slice(0, 10);
        if (day !== filters.date) return false;
      }
      return true;
    });
  }, [history, filters]);

  function pickResponse(variant: AvisResponseVariant) {
    setSelectedId(variant.id);
    setEditedResponse(variant.text);
    setAssistProposal(null);
    setCopied(false);
  }

  function loadCreation(creation: Creation) {
    const parsed = parseAvisContent(creation.content);
    if (!parsed) {
      setError("Cette entrée d'historique n'est pas lisible.");
      return;
    }
    setCreationId(creation.id);
    setInput(parsed.input);
    setAnalysis(parsed.analysis);
    setResponses(parsed.responses);
    const chosen =
      parsed.responses.find((item) => item.id === parsed.selectedResponseId) ??
      parsed.responses[0];
    setSelectedId(chosen?.id ?? "professionnelle");
    setEditedResponse(parsed.editedResponse || chosen?.text || "");
    setAssistProposal(null);
    setInfo("Analyse rechargée depuis l'historique.");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function generate() {
    setLoading(true);
    setError("");
    setInfo("");
    setAssistProposal(null);
    setCopied(false);
    try {
      const establishmentId = readActiveEstablishment(readConfirmedOrganizationId())?.id ?? null;
      const response = await orgFetch("/api/avis", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fields: input,
          ...(establishmentId ? { establishmentId } : {}),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Analyse impossible.");

      setAnalysis(data.analysis);
      setResponses(Array.isArray(data.responses) ? data.responses : []);
      const first = Array.isArray(data.responses) ? data.responses[0] : null;
      setSelectedId(first?.id ?? "professionnelle");
      setEditedResponse(first?.text ?? "");
      setCreationId(typeof data.id === "string" ? data.id : null);
      setInfo(
        textCreditConsumedNotice(
          account,
          data.humanReviewRequired
            ? "Analyse terminée · attention : vérification humaine recommandée. 1 crédit texte consommé."
            : "Analyse et 3 réponses générées · 1 crédit texte consommé.",
          data.persisted === true || (typeof data.id === "string" && data.id.length > 0),
        ),
      );
      if (account && data.quotas?.text) {
        setAccount({
          ...account,
          used: data.quotas.text.used,
          limit: data.quotas.text.limit,
          remaining: data.quotas.text.remaining,
          quotas: {
            ...account.quotas!,
            text: data.quotas.text,
          },
        });
      }
      setHistory(await fetchCreations("avis").catch(() => []));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Erreur");
    } finally {
      setLoading(false);
    }
  }

  async function runAssist(action: AvisAssistAction) {
    if (editedResponse.trim().length < 8) {
      setError("Écrivez ou sélectionnez une réponse avant de l'améliorer.");
      return;
    }
    setAssisting(true);
    setError("");
    try {
      const response = await orgFetch("/api/avis/assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          draft: editedResponse,
          sector: input.sector,
          review: input.review,
          language: translateLang,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Amélioration impossible.");
      setAssistProposal({
        action,
        text: String(data.proposal ?? ""),
        notes: String(data.notes ?? ""),
      });
      setInfo("Proposition prête — acceptez-la pour l'appliquer à votre brouillon.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Amélioration impossible.");
    } finally {
      setAssisting(false);
    }
  }

  function acceptAssist() {
    if (!assistProposal) return;
    setEditedResponse(assistProposal.text);
    setAssistProposal(null);
    setInfo("Proposition appliquée. Vous pouvez encore la modifier avant de copier.");
  }

  async function copyResponse() {
    if (!editedResponse.trim()) return;
    await navigator.clipboard.writeText(editedResponse);
    setCopied(true);
    setInfo("Réponse copiée. Aucune publication automatique n'est effectuée.");
  }

  async function removeEntry(id: string) {
    if (!window.confirm("Supprimer cette analyse de votre historique ?")) return;
    try {
      await removeCreation(id);
      setHistory((current) => current.filter((item) => item.id !== id));
      if (creationId === id) setCreationId(null);
      setInfo("Entrée supprimée.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Suppression impossible.");
    }
  }

  function toggleFavorite(id: string) {
    setFavorites(toggleFavoriteId(id));
  }

  function restart() {
    setInput(emptyInput(account?.shopName ?? ""));
    setAnalysis(null);
    setResponses([]);
    setEditedResponse("");
    setSelectedId("professionnelle");
    setCreationId(null);
    setAssistProposal(null);
    setError("");
    setInfo("");
    setCopied(false);
  }

  const formBody = (
    <div className="mt-6 space-y-4">
      <label className="block text-sm font-medium">
        Avis client *
        <textarea
          value={input.review}
          onChange={(event) => setInput({ ...input, review: event.target.value })}
          placeholder="Collez ici l'avis reçu sur Google, Facebook, Tripadvisor…"
          rows={6}
          className={inputClass}
        />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium">
          Nom du commerce
          <input
            value={input.companyName}
            onChange={(event) => setInput({ ...input, companyName: event.target.value })}
            className={inputClass}
          />
        </label>
        <label className="block text-sm font-medium">
          Secteur d&apos;activité
          <select
            value={input.sector}
            onChange={(event) => setInput({ ...input, sector: event.target.value })}
            className={inputClass}
          >
            {AVIS_SECTORS.map((sector) => (
              <option key={sector}>{sector}</option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-medium">
          Nom du client
          <input
            value={input.customerName}
            onChange={(event) => setInput({ ...input, customerName: event.target.value })}
            placeholder="Facultatif"
            className={inputClass}
          />
        </label>
        <label className="block text-sm font-medium">
          Note / 5
          <select
            value={input.rating}
            onChange={(event) => setInput({ ...input, rating: event.target.value })}
            className={inputClass}
          >
            <option value="">Non précisée</option>
            {["5", "4", "3", "2", "1"].map((star) => (
              <option key={star} value={star}>
                {star} étoile{star === "1" ? "" : "s"}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-medium">
          Plateforme
          <select
            value={input.platform}
            onChange={(event) => setInput({ ...input, platform: event.target.value })}
            className={inputClass}
          >
            {AVIS_PLATFORMS.map((platform) => (
              <option key={platform}>{platform}</option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-medium">
          Ton préféré
          <select
            value={input.tone}
            onChange={(event) => setInput({ ...input, tone: event.target.value })}
            className={inputClass}
          >
            {AVIS_TONES.map((tone) => (
              <option key={tone}>{tone}</option>
            ))}
          </select>
        </label>
      </div>
      <label className="block text-sm font-medium">
        Contexte de la situation
        <textarea
          value={input.context}
          onChange={(event) => setInput({ ...input, context: event.target.value })}
          placeholder="Ex. client régulier, incident déjà traité en boutique…"
          rows={3}
          className={inputClass}
        />
      </label>
      <div className="flex flex-col gap-3 sm:flex-row">
        <button
          type="button"
          onClick={generate}
          disabled={loading || formLocked || !account || input.review.trim().length < 8}
          className="btn-primary flex-1 disabled:opacity-60"
        >
          {loading
            ? "Analyse en cours…"
            : lockedByOps
              ? "Indisponible pour le moment"
              : lockedByPlan
                ? `Réservé ${minPlanLabel("premium")}`
                : "Générer mes réponses"}
        </button>
        <button type="button" onClick={restart} className="btn-secondary">
          Recommencer
        </button>
      </div>
    </div>
  );

  return (
    <div className="mx-auto grid max-w-6xl gap-6">
      <section className="rise surface-card p-6 md:p-8">
        <div className="flex items-start gap-4">
          <ToolIcon slug="avis" />
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-turquoise">
              Assistant
            </p>
            <h1 className="page-title mt-1 font-display tracking-tight">Assistant Avis Clients IA</h1>
          </div>
        </div>
        <p className="mt-4 text-sm leading-6 text-muted">
          Collez un avis, obtenez une analyse claire et trois propositions de réponse. Aucune
          publication automatique — vous copiez et publiez vous-même.
        </p>
        <p className="mt-4 rounded-2xl bg-accent-soft px-4 py-3 text-sm text-accent-deep">
          {account
            ? account.isAdmin
              ? `Mode test administrateur · texte ${account.used} / ${account.limit}`
              : account.previewSimulation
                ? `Offre ${planName(account.plan)} · texte ${account.quotas?.text.used ?? account.used} / ${account.quotas?.text.limit ?? account.limit} · ${PREVIEW_SIMULATION_NOTICE}`
                : `Offre ${planName(account.plan)} · texte ${account.quotas?.text.used ?? account.used} / ${account.quotas?.text.limit ?? account.limit} · ${account.mode === "demo" ? "mode démo" : "mode réel"}`
            : accountLoaded
              ? "Connectez-vous pour analyser un avis."
              : "Chargement de votre offre…"}
        </p>

        {formLocked ? (
          <div className="mt-6">
            <PlanGate
              plan={account?.plan}
              required="premium"
              toolSlug="avis"
              isAdmin={account?.isAdmin}
              preview={formBody}
            >
              {formBody}
            </PlanGate>
          </div>
        ) : (
          formBody
        )}

        {error && (
          <div className="mt-4 rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-4 text-sm leading-6 text-rose-100">
            <p>{error}</p>
            {(error.includes("Premium") || error.includes("abonnement")) && (
              <Link href="/tarifs" className="mt-3 inline-block font-semibold text-accent">
                Voir les abonnements
              </Link>
            )}
          </div>
        )}
        {info && (
          <p className="mt-4 rounded-2xl border border-turquoise/30 bg-turquoise/10 px-4 py-3 text-sm text-turquoise">
            {info}
          </p>
        )}
      </section>

      {analysis && (
        <section className="grid gap-6 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
          <article className="rise surface-card p-6 md:p-8">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="font-display text-2xl">Analyse</h2>
              <span
                className={`rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-[0.12em] ${sentimentTone(analysis.sentiment)}`}
              >
                {sentimentLabel(analysis.sentiment)}
              </span>
              <span className="rounded-full border border-line px-3 py-1 text-xs text-muted">
                Urgence {analysis.urgency}
              </span>
            </div>

            {analysis.humanReviewRequired && (
              <div className="mt-4 rounded-2xl border border-orange/40 bg-orange/10 px-4 py-3 text-sm leading-6 text-orange">
                Situation sensible détectée
                {analysis.sensitiveReasons.length > 0
                  ? ` : ${analysis.sensitiveReasons.join(" · ")}`
                  : "."}{" "}
                Vérification humaine recommandée avant toute publication. Les formulations restent
                prudentes.
              </div>
            )}

            <dl className="mt-5 space-y-4 text-sm">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">
                  Sujet principal
                </dt>
                <dd className="mt-1">{analysis.mainTopic || "—"}</dd>
              </div>
              {analysis.issue ? (
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">
                    Problème éventuel
                  </dt>
                  <dd className="mt-1">{analysis.issue}</dd>
                </div>
              ) : null}
              <div>
                <dt className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">
                  Points positifs
                </dt>
                <dd className="mt-1">
                  {analysis.positives.length ? (
                    <ul className="list-disc space-y-1 pl-5">
                      {analysis.positives.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  ) : (
                    "Aucun point positif explicite."
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">
                  Points négatifs
                </dt>
                <dd className="mt-1">
                  {analysis.negatives.length ? (
                    <ul className="list-disc space-y-1 pl-5">
                      {analysis.negatives.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  ) : (
                    "Aucun point négatif explicite."
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">
                  Recommandations
                </dt>
                <dd className="mt-1">
                  <ul className="list-disc space-y-1 pl-5">
                    {analysis.recommendations.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </dd>
              </div>
            </dl>
          </article>

          <article className="rise surface-card p-6 md:p-8" style={{ animationDelay: "80ms" }}>
            <h2 className="font-display text-2xl">Trois propositions</h2>
            <p className="mt-2 text-sm text-muted">
              Choisissez une variante, modifiez-la, puis copiez-la pour la publier manuellement.
            </p>
            <div className="mt-5 grid gap-3">
              {responses.map((variant, index) => {
                const active = variant.id === selectedId;
                return (
                  <button
                    key={variant.id}
                    type="button"
                    onClick={() => pickResponse(variant)}
                    className={`rounded-2xl border px-4 py-4 text-left transition ${
                      active
                        ? "border-electric/60 bg-gradient-to-br from-electric/20 via-violet/15 to-turquoise/10 shadow-lg shadow-electric/10"
                        : "border-line bg-white/5 hover:border-electric/30"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-electric">
                        Option {index + 1}
                      </p>
                      {active && (
                        <span className="rounded-full bg-electric/20 px-2 py-0.5 text-[10px] font-semibold text-electric">
                          Sélectionnée
                        </span>
                      )}
                    </div>
                    <p className="mt-1 font-medium">{variant.label}</p>
                    <p className="mt-2 line-clamp-3 text-sm leading-6 text-muted">{variant.text}</p>
                  </button>
                );
              })}
            </div>

            <label className="mt-6 block text-sm font-medium">
              Votre réponse (modifiable)
              <textarea
                value={editedResponse}
                onChange={(event) => {
                  setEditedResponse(event.target.value);
                  setCopied(false);
                }}
                rows={8}
                className={inputClass}
              />
            </label>

            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={copyResponse} className="btn-primary" disabled={!editedResponse}>
                {copied ? "Copié" : "Copier la réponse"}
              </button>
              <button
                type="button"
                onClick={() => runAssist("improve")}
                disabled={assisting}
                className="btn-secondary"
              >
                {assisting ? "Amélioration…" : "Améliorer ma réponse"}
              </button>
            </div>

            <div className="mt-5">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">
                Assistant intelligent
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {AVIS_ASSIST_ACTIONS.filter((action) => action !== "improve").map((action) => (
                  <button
                    key={action}
                    type="button"
                    disabled={assisting}
                    onClick={() => runAssist(action)}
                    className="chip disabled:opacity-50"
                  >
                    {ASSIST_LABELS[action]}
                  </button>
                ))}
              </div>
              <label className="mt-3 flex flex-col gap-2 text-sm text-muted sm:flex-row sm:items-center">
                Langue de traduction
                <select
                  value={translateLang}
                  onChange={(event) => setTranslateLang(event.target.value)}
                  className="field sm:w-auto"
                >
                  {["anglais", "espagnol", "allemand", "italien", "portugais"].map((lang) => (
                    <option key={lang}>{lang}</option>
                  ))}
                </select>
              </label>
            </div>

            {assistProposal && (
              <div className="mt-5 rounded-2xl border border-violet/40 bg-violet/10 px-4 py-4">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-violet">
                  Proposition · {ASSIST_LABELS[assistProposal.action]}
                </p>
                {assistProposal.notes && (
                  <p className="mt-2 text-xs text-muted">{assistProposal.notes}</p>
                )}
                <p className="mt-3 whitespace-pre-line text-sm leading-7">{assistProposal.text}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button type="button" onClick={acceptAssist} className="btn-primary">
                    Accepter la proposition
                  </button>
                  <button
                    type="button"
                    onClick={() => setAssistProposal(null)}
                    className="btn-secondary"
                  >
                    Garder mon texte
                  </button>
                </div>
              </div>
            )}
          </article>
        </section>
      )}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[
          { label: "Avis analysés", value: stats.analyzed },
          { label: "Réponses générées", value: stats.generated },
          { label: "Positifs", value: stats.positive },
          { label: "Négatifs", value: stats.negative },
          { label: "Mitigés", value: stats.mixed },
          { label: "Enregistrés", value: stats.saved },
        ].map((item) => (
          <article key={item.label} className="surface-card p-5">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">
              {item.label}
            </p>
            <p className="mt-2 font-display text-3xl">{item.value}</p>
            <p className="mt-1 text-[11px] text-muted">Données de votre historique uniquement</p>
          </article>
        ))}
      </section>

      <section className="surface-card p-6 md:p-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl">Historique & favoris</h2>
            <p className="mt-2 text-sm text-muted">
              Recherchez, filtrez et retrouvez vos analyses. Les favoris sont stockés sur cet
              appareil.
            </p>
          </div>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <input
            value={filters.query}
            onChange={(event) => setFilters({ ...filters, query: event.target.value })}
            placeholder="Rechercher un avis…"
            className="field text-sm sm:col-span-2"
          />
          <select
            value={filters.sentiment}
            onChange={(event) =>
              setFilters({
                ...filters,
                sentiment: event.target.value as HistoryFilters["sentiment"],
              })
            }
            className="field text-sm"
          >
            <option value="all">Tous les sentiments</option>
            <option value="positif">Positif</option>
            <option value="mitige">Mitigé</option>
            <option value="negatif">Négatif</option>
          </select>
          <select
            value={filters.platform}
            onChange={(event) => setFilters({ ...filters, platform: event.target.value })}
            className="field text-sm"
          >
            <option value="all">Toutes les plateformes</option>
            {AVIS_PLATFORMS.map((platform) => (
              <option key={platform} value={platform}>
                {platform}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={filters.date}
            onChange={(event) => setFilters({ ...filters, date: event.target.value })}
            className="field text-sm sm:col-span-2 lg:col-span-2"
          />
        </div>

        {filteredHistory.length === 0 ? (
          <p className="mt-6 text-sm text-muted">Aucune analyse enregistrée pour ces filtres.</p>
        ) : (
          <div className="mt-6 grid gap-3 md:grid-cols-2">
            {filteredHistory.map((creation) => {
              const parsed = parseAvisContent(creation.content);
              const fav = favorites.includes(creation.id);
              const reply =
                parsed?.editedResponse ||
                parsed?.responses.find((item) => item.id === parsed.selectedResponseId)?.text ||
                parsed?.responses[0]?.text ||
                "";
              return (
                <article
                  key={creation.id}
                  className="rounded-2xl border border-line bg-white/5 px-4 py-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-turquoise">
                        {parsed ? sentimentLabel(parsed.analysis.sentiment) : "Avis"}
                        {parsed?.input.platform ? ` · ${parsed.input.platform}` : ""}
                      </p>
                      <p className="mt-1 font-medium">{creation.title}</p>
                      <p className="mt-1 text-[11px] text-muted">
                        {new Date(creation.createdAt).toLocaleString("fr-FR", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleFavorite(creation.id)}
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        fav ? "bg-warm/20 text-warm" : "border border-line text-muted"
                      }`}
                    >
                      {fav ? "Favori" : "Favori +"}
                    </button>
                  </div>
                  <p className="mt-3 line-clamp-3 text-sm leading-6 text-muted">
                    {parsed?.input.review || creation.content}
                  </p>
                  <div className="mt-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                    <button type="button" onClick={() => loadCreation(creation)} className="chip">
                      Rouvrir
                    </button>
                    {reply && (
                      <button
                        type="button"
                        onClick={async () => {
                          await navigator.clipboard.writeText(reply);
                          setInfo("Réponse de l'historique copiée.");
                        }}
                        className="chip"
                      >
                        Copier
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => removeEntry(creation.id)}
                      className="chip border-rose-400/40 text-rose-200"
                    >
                      Supprimer
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="surface-card p-6 md:p-8">
        <h2 className="font-display text-2xl">Connexions futures</h2>
        <p className="mt-2 text-sm leading-6 text-muted">
          Google Business Profile, Facebook, Tripadvisor et Trustpilot pourront être branchés plus
          tard via leurs API officielles. Pour cette version, vous collez l&apos;avis manuellement.
          Aucune réponse n&apos;est publiée automatiquement.
        </p>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {AVIS_FUTURE_CONNECTORS.map((connector) => (
            <li
              key={connector.id}
              className="rounded-2xl border border-line bg-white/5 px-4 py-3 text-sm"
            >
              <p className="font-medium">{connector.label}</p>
              <p className="mt-1 text-xs text-muted">Prévu · récupération et publication désactivées</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
