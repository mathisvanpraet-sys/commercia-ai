"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { fetchAccount, type Account } from "@/lib/account";
import { orgFetch, readConfirmedOrganizationId } from "@/lib/org/org-api";
import { isToolOperational } from "@/lib/billing/plan-access";
import { minPlanLabel, planAllows, planName } from "@/lib/catalog";
import { calendarToCsv, calendarToPrintableHtml } from "@/lib/calendar/export";
import { toolLinkForPost } from "@/lib/calendar/links";
import {
  CALENDAR_CONTENT_TYPES,
  CALENDAR_FREQUENCIES,
  CALENDAR_NETWORKS,
  CALENDAR_SECTORS,
  CALENDAR_STATUS_LABELS,
  CALENDAR_STATUSES,
  type CalendarBrief,
  type CalendarNetwork,
  type CalendarStatus,
  type MarketingCalendar,
  type MarketingPost,
} from "@/lib/calendar/types";
import { PlanGate } from "@/components/plan-gate";
import { textCreditConsumedNotice } from "@/lib/preview-copy";
import { ToolIcon } from "@/components/tool-icon";
import { readActiveEstablishment } from "@/lib/org/establishment-context";

type ViewMode = "month" | "week" | "day" | "list";

const NETWORK_COLORS: Record<string, string> = {
  Instagram: "from-[#f97316] to-[#db2777]",
  Facebook: "from-[#2563eb] to-[#1d4ed8]",
  TikTok: "from-[#22d3ee] to-[#111827]",
};

function subscribeClientClock() {
  return () => {};
}

function readClientToday() {
  return new Date().toISOString().slice(0, 10);
}

function readServerToday() {
  return "";
}

function emptyBrief(shopName = "", startDate = ""): CalendarBrief {
  return {
    companyName: shopName,
    sector: "Commerce indépendant",
    audience: "",
    networks: ["Instagram", "Facebook"],
    goals: "Faire venir en boutique",
    frequency: CALENDAR_FREQUENCIES[1],
    promotions: "",
    events: "",
    // startDate filled after mount — new Date() during render breaks Cache Components prerender.
    startDate,
  };
}

export function CalendarWorkspace() {
  const searchParams = useSearchParams();
  const [account, setAccount] = useState<Account | null>(null);
  const [accountLoaded, setAccountLoaded] = useState(false);
  const [brief, setBrief] = useState<CalendarBrief>(() => emptyBrief());
  const [calendar, setCalendar] = useState<MarketingCalendar | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [view, setView] = useState<ViewMode>("month");
  const [focusDate, setFocusDate] = useState("");
  const [filterNetwork, setFilterNetwork] = useState("all");
  const [filterType, setFilterType] = useState("all");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [sqlHint, setSqlHint] = useState("");
  const [assistNotes, setAssistNotes] = useState<string[]>([]);
  const [campaignName, setCampaignName] = useState("");
  const clientToday = useSyncExternalStore(subscribeClientClock, readClientToday, readServerToday);
  const commercePrefill =
    searchParams.get("prefill") === "1" ? (searchParams.get("commerce")?.trim().slice(0, 80) ?? "") : "";

  if (commercePrefill && !brief.companyName) {
    setBrief((current) =>
      current.companyName ? current : { ...current, companyName: commercePrefill },
    );
  }

  useEffect(() => {
    fetchAccount()
      .then((next) => {
        setAccount(next);
        if (next?.shopName) {
          setBrief((current) => ({
            ...current,
            companyName: current.companyName || next.shopName,
          }));
        }
      })
      .finally(() => setAccountLoaded(true));
  }, []);

  const selected = useMemo(
    () => calendar?.posts.find((post) => post.id === selectedId) ?? null,
    [calendar, selectedId],
  );

  const filteredPosts = useMemo(() => {
    if (!calendar) return [];
    return calendar.posts.filter((post) => {
      if (filterNetwork !== "all" && post.network !== filterNetwork) return false;
      if (filterType !== "all" && post.contentType !== filterType) return false;
      return true;
    });
  }, [calendar, filterNetwork, filterType]);

  const effectiveFocusDate =
    focusDate ||
    calendar?.brief.startDate ||
    filteredPosts[0]?.date ||
    clientToday;

  const weekPosts = useMemo(() => {
    if (!effectiveFocusDate) return filteredPosts.slice(0, 7);
    const start = new Date(`${effectiveFocusDate}T12:00:00`);
    if (Number.isNaN(start.getTime())) return filteredPosts.slice(0, 7);
    const end = new Date(start);
    end.setDate(end.getDate() + 6);
    return filteredPosts.filter((post) => {
      const day = new Date(`${post.date}T12:00:00`);
      if (Number.isNaN(day.getTime())) return false;
      return day >= start && day <= end;
    });
  }, [filteredPosts, effectiveFocusDate]);

  const dayPosts = useMemo(() => {
    if (!effectiveFocusDate) return filteredPosts.slice(0, 1);
    return filteredPosts.filter((post) => post.date === effectiveFocusDate);
  }, [filteredPosts, effectiveFocusDate]);

  function shiftFocus(days: number) {
    const base = effectiveFocusDate || clientToday;
    const next = new Date(`${base}T12:00:00`);
    if (Number.isNaN(next.getTime())) return;
    next.setDate(next.getDate() + days);
    setFocusDate(next.toISOString().slice(0, 10));
  }

  const visiblePosts =
    view === "week" ? weekPosts : view === "day" ? dayPosts : filteredPosts;

  const lockedByPlan =
    Boolean(account) && !account!.isAdmin && !planAllows(account!.plan, "pro");
  const lockedByOps =
    Boolean(account) && !account!.isAdmin && !isToolOperational("calendrier");
  const formLocked = lockedByPlan || lockedByOps;

  async function generate() {
    setLoading(true);
    setError("");
    setInfo("");
    try {
      const establishmentId = readActiveEstablishment(readConfirmedOrganizationId())?.id ?? null;
      const response = await orgFetch("/api/calendrier", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brief: { ...brief, startDate: brief.startDate || clientToday },
          ...(establishmentId ? { establishmentId } : {}),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Génération impossible.");
      setCalendar(data.calendar);
      setSelectedId(data.calendar?.posts?.[0]?.id ?? null);
      setSqlHint(typeof data.sqlHint === "string" ? data.sqlHint : "");
      setInfo(
        textCreditConsumedNotice(
          account,
          data.tablesReady
            ? "Calendrier 30 jours généré · 1 crédit texte consommé."
            : "Calendrier généré (stockage de secours). 1 crédit texte consommé.",
          data.persisted === true || Boolean(data.calendar?.creationId),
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
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Erreur");
    } finally {
      setLoading(false);
    }
  }

  async function savePost(patch: Partial<MarketingPost>) {
    if (!calendar || !selected) return;
    setSaving(true);
    setError("");
    try {
      const response = await orgFetch(`/api/calendrier/${calendar.creationId || calendar.id}/posts/${selected.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Sauvegarde impossible.");
      if (data.calendar) {
        setCalendar(data.calendar);
        setInfo("Publication enregistrée (aucun crédit supplémentaire).");
      } else {
        setCalendar({
          ...calendar,
          posts: calendar.posts.map((post) =>
            post.id === selected.id ? { ...post, ...patch } : post,
          ),
        });
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sauvegarde impossible.");
    } finally {
      setSaving(false);
    }
  }

  async function duplicatePost() {
    if (!calendar || !selected) return;
    const response = await orgFetch(
      `/api/calendrier/${calendar.creationId || calendar.id}/posts/${selected.id}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "duplicate" }),
      },
    );
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "Duplication impossible.");
      return;
    }
    setCalendar(data.calendar);
    setInfo("Publication dupliquée.");
  }

  async function deletePost() {
    if (!calendar || !selected) return;
    if (!window.confirm("Supprimer cette publication ?")) return;
    const response = await orgFetch(
      `/api/calendrier/${calendar.creationId || calendar.id}/posts/${selected.id}`,
      { method: "DELETE" },
    );
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "Suppression impossible.");
      return;
    }
    setCalendar(data.calendar);
    setSelectedId(data.calendar?.posts?.[0]?.id ?? null);
  }

  async function createCampaign() {
    if (!calendar || !campaignName.trim()) return;
    const response = await orgFetch(`/api/calendrier/${calendar.creationId || calendar.id}/campaigns`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: campaignName,
        description: "",
        startDate: calendar.brief.startDate,
        endDate: calendar.posts[calendar.posts.length - 1]?.date ?? "",
        objective: calendar.brief.goals,
        networks: calendar.brief.networks,
        status: "A preparer",
        postIds: selected ? [selected.id] : [],
      }),
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "Campagne impossible.");
      return;
    }
    setCalendar(data.calendar);
    setCampaignName("");
    setInfo("Campagne créée.");
  }

  async function runAudit() {
    if (!calendar) return;
    const summary = calendar.posts
      .map((post) => `${post.date}|${post.network}|${post.contentType}|${post.subject}`)
      .join("\n");
    const response = await orgFetch("/api/calendrier/assist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "audit",
        sector: brief.sector,
        postsSummary: summary,
      }),
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "Audit impossible.");
      return;
    }
    const advice = Array.isArray(data.result?.advice) ? data.result.advice.map(String) : [];
    setAssistNotes(advice);
  }

  async function improveSelected() {
    if (!selected) return;
    const response = await orgFetch("/api/calendrier/assist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "improve",
        sector: brief.sector,
        text: selected.body,
      }),
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "Amélioration impossible.");
      return;
    }
    const improved = String(data.result?.improved ?? "");
    const hashtags = String(data.result?.hashtags ?? selected.hashtags);
    if (!improved) return;
    if (!window.confirm("Appliquer le texte amélioré proposé par l'IA ?")) return;
    await savePost({ body: improved, hashtags: hashtags || selected.hashtags });
  }

  function exportCsv() {
    if (!calendar) return;
    const blob = new Blob([calendarToCsv(calendar)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${calendar.title.replace(/[^\w\-]+/g, "_").slice(0, 50)}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  function exportPdf() {
    if (!calendar) return;
    const html = calendarToPrintableHtml(calendar);
    const popup = window.open("", "_blank", "noopener,noreferrer,width=900,height=700");
    if (!popup) {
      setError("Autorisez les pop-ups pour l'export PDF / impression.");
      return;
    }
    popup.document.write(html);
    popup.document.close();
  }

  const briefForm = (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-medium">
          Entreprise
          <input
            className="field mt-2 text-sm"
            value={brief.companyName}
            onChange={(event) => setBrief({ ...brief, companyName: event.target.value })}
          />
        </label>
        <label className="block text-sm font-medium">
          Secteur
          <select
            className="field mt-2 text-sm"
            value={brief.sector}
            onChange={(event) => setBrief({ ...brief, sector: event.target.value })}
          >
            {CALENDAR_SECTORS.map((sector) => (
              <option key={sector}>{sector}</option>
            ))}
          </select>
        </label>
      </div>
      <label className="block text-sm font-medium">
        Clientèle
        <input
          className="field mt-2 text-sm"
          value={brief.audience}
          onChange={(event) => setBrief({ ...brief, audience: event.target.value })}
          placeholder="Familles du quartier, actifs midi…"
        />
      </label>
      <div>
        <p className="text-sm font-medium">Réseaux</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {CALENDAR_NETWORKS.map((network) => {
            const active = brief.networks.includes(network);
            return (
              <button
                key={network}
                type="button"
                className={`chip ${active ? "chip-active" : ""}`}
                onClick={() =>
                  setBrief((current) => ({
                    ...current,
                    networks: active
                      ? current.networks.filter((item) => item !== network)
                      : [...current.networks, network],
                  }))
                }
              >
                {network}
              </button>
            );
          })}
        </div>
      </div>
      <label className="block text-sm font-medium">
        Objectifs
        <textarea
          className="field mt-2 text-sm"
          rows={2}
          value={brief.goals}
          onChange={(event) => setBrief({ ...brief, goals: event.target.value })}
        />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-medium">
          Fréquence
          <select
            className="field mt-2 text-sm"
            value={brief.frequency}
            onChange={(event) => setBrief({ ...brief, frequency: event.target.value })}
          >
            {CALENDAR_FREQUENCIES.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-medium">
          Date de début
          <input
            type="date"
            className="field mt-2 text-sm"
            value={brief.startDate || clientToday}
            onChange={(event) => setBrief({ ...brief, startDate: event.target.value })}
          />
        </label>
      </div>
      <label className="block text-sm font-medium">
        Promotions prévues (ne pas inventer d&apos;autres)
        <textarea
          className="field mt-2 text-sm"
          rows={2}
          value={brief.promotions}
          onChange={(event) => setBrief({ ...brief, promotions: event.target.value })}
        />
      </label>
      <label className="block text-sm font-medium">
        Événements importants
        <textarea
          className="field mt-2 text-sm"
          rows={2}
          value={brief.events}
          onChange={(event) => setBrief({ ...brief, events: event.target.value })}
        />
      </label>
      <button
        type="button"
        onClick={generate}
        disabled={loading || formLocked || !account || brief.networks.length === 0}
        className="btn-primary w-full disabled:opacity-60"
      >
        {loading
          ? "Génération des 30 jours…"
          : lockedByOps
            ? "Indisponible pour le moment"
            : lockedByPlan
              ? `Réservé ${minPlanLabel("pro")}`
              : "Générer mon calendrier marketing"}
      </button>
      <p className="text-xs text-muted">
        {account?.previewSimulation
          ? "Simulation Preview : aucun crédit texte n'est débité. Aucune publication automatique sur les réseaux."
          : "1 crédit texte par génération. Aucune publication automatique sur les réseaux."}{" "}
        « Programmé » = planification manuelle.
      </p>
    </div>
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <section className="rise surface-card p-5 md:p-8">
        <div className="flex items-start gap-4">
          <ToolIcon slug="calendrier" />
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-violet">Outil</p>
            <h1 className="page-title mt-1 font-display tracking-tight">
              Calendrier marketing IA
            </h1>
          </div>
        </div>
        <p className="mt-4 text-sm leading-6 text-muted">
          Planifiez 30 jours de contenus, organisez vos campagnes et ouvrez Instagram, visuels ou PLV avec le
          contenu prérempli.
        </p>
        <p className="mt-4 rounded-2xl bg-accent-soft px-4 py-3 text-sm text-accent-deep">
          {account
            ? `Offre ${planName(account.plan)} · texte ${account.quotas?.text.used ?? account.used} / ${account.quotas?.text.limit ?? account.limit}`
            : accountLoaded
              ? "Connectez-vous pour générer un calendrier."
              : "Chargement de votre offre…"}
        </p>
        {formLocked ? (
          <div className="mt-6">
            <PlanGate plan={account?.plan} required="pro" toolSlug="calendrier" isAdmin={account?.isAdmin} preview={briefForm}>
              {briefForm}
            </PlanGate>
          </div>
        ) : (
          <div className="mt-6">{briefForm}</div>
        )}
        {info ? <p className="mt-4 text-sm text-turquoise">{info}</p> : null}
        {sqlHint ? <p className="mt-2 text-xs text-muted">{sqlHint}</p> : null}
        {error ? <p className="mt-4 text-sm text-rose-300">{error}</p> : null}
      </section>

      {calendar ? (
        <section className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
          <div className="surface-card p-5 md:p-6">
            <div className="sticky top-2 z-10 -mx-1 flex flex-wrap gap-2 rounded-2xl border border-line bg-[color-mix(in_srgb,var(--surface)_92%,transparent)] p-2 backdrop-blur-md">
              {(["month", "week", "day", "list"] as ViewMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setView(mode)}
                  className={`chip ${view === mode ? "chip-active" : ""}`}
                >
                  {mode === "month"
                    ? "Mensuelle"
                    : mode === "week"
                      ? "Hebdo"
                      : mode === "day"
                        ? "Jour"
                        : "Liste"}
                </button>
              ))}
            </div>

            {(view === "week" || view === "day") && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => shiftFocus(view === "week" ? -7 : -1)}
                >
                  ←
                </button>
                <label className="flex min-w-0 flex-1 items-center gap-2 text-sm">
                  <span className="shrink-0 text-muted">{view === "week" ? "Semaine du" : "Jour"}</span>
                  <input
                    type="date"
                    className="field text-sm"
                    value={effectiveFocusDate}
                    onChange={(event) => setFocusDate(event.target.value)}
                  />
                </label>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => shiftFocus(view === "week" ? 7 : 1)}
                >
                  →
                </button>
              </div>
            )}

            <div className="mt-3 mobile-actions">
              <button type="button" onClick={exportCsv} className="btn-secondary w-full sm:w-auto">
                CSV
              </button>
              <button type="button" onClick={exportPdf} className="btn-secondary w-full sm:w-auto">
                PDF / Imprimer
              </button>
              <button type="button" onClick={runAudit} className="btn-secondary w-full sm:w-auto">
                Audit IA
              </button>
            </div>

            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              <select
                className="field text-sm"
                value={filterNetwork}
                onChange={(event) => setFilterNetwork(event.target.value)}
              >
                <option value="all">Tous réseaux</option>
                {CALENDAR_NETWORKS.map((network) => (
                  <option key={network}>{network}</option>
                ))}
              </select>
              <select
                className="field text-sm"
                value={filterType}
                onChange={(event) => setFilterType(event.target.value)}
              >
                <option value="all">Tous types</option>
                {CALENDAR_CONTENT_TYPES.map((type) => (
                  <option key={type}>{type}</option>
                ))}
                <option value="Promotion">Promotions</option>
                <option value="Nouveauté">Nouveautés</option>
                <option value="Conseil">Conseils</option>
                <option value="Événement">Événements</option>
              </select>
            </div>

            <div className="mt-4 grid max-h-[min(34rem,60vh)] gap-2 overflow-auto overscroll-contain sm:grid-cols-2 xl:grid-cols-3">
              {visiblePosts.length === 0 ? (
                <p className="col-span-full rounded-2xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
                  Aucune publication pour cette période ou ces filtres.
                </p>
              ) : (
                visiblePosts.map((post) => (
                  <button
                    key={post.id}
                    type="button"
                    onClick={() => setSelectedId(post.id)}
                    className={`rounded-2xl border p-3 text-left transition ${
                      selectedId === post.id
                        ? "border-accent bg-accent-soft/40"
                        : "border-line bg-white/5 hover:border-accent/40"
                    }`}
                  >
                    <div
                      className={`inline-flex rounded-full bg-gradient-to-r px-2 py-0.5 text-[10px] font-semibold text-white ${
                        NETWORK_COLORS[post.network] ?? "from-violet to-accent"
                      }`}
                    >
                      {post.network}
                    </div>
                    <p className="mt-2 text-xs text-muted">
                      {post.date} · {post.suggestedTime}
                    </p>
                    <p className="mt-1 text-sm font-medium">{post.subject}</p>
                    <p className="mt-1 text-xs text-muted">
                      {post.contentType} · {CALENDAR_STATUS_LABELS[post.status]}
                    </p>
                  </button>
                ))
              )}
            </div>

            {assistNotes.length ? (
              <div className="mt-4 rounded-2xl border border-line bg-white/5 p-4 text-sm">
                <p className="font-medium">Conseils assistant</p>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-muted">
                  {assistNotes.map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div className="mt-4 rounded-2xl border border-line bg-white/5 p-4">
              <p className="text-sm font-medium">Campagnes</p>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                <input
                  className="field min-w-0 flex-1 text-sm"
                  value={campaignName}
                  onChange={(event) => setCampaignName(event.target.value)}
                  placeholder="Soldes d'hiver"
                />
                <button type="button" className="btn-secondary w-full sm:w-auto" onClick={createCampaign}>
                  Créer
                </button>
              </div>
              <div className="mt-3 space-y-2">
                {calendar.campaigns.map((campaign) => (
                  <div key={campaign.id} className="rounded-xl border border-line px-3 py-2 text-sm">
                    <p className="font-medium">{campaign.name}</p>
                    <p className="text-xs text-muted">
                      {campaign.startDate || "—"} → {campaign.endDate || "—"} ·{" "}
                      {CALENDAR_STATUS_LABELS[campaign.status]} · {campaign.postIds.length} posts
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="surface-card p-5 md:p-6">
            <h2 className="font-display text-2xl">Publication</h2>
            {!selected ? (
              <p className="mt-4 text-sm text-muted">Sélectionnez une carte pour l&apos;éditer.</p>
            ) : (
              <div className="mt-4 space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-sm font-medium">
                    Date
                    <input
                      type="date"
                      className="field mt-2 text-sm"
                      value={selected.date}
                      onChange={(event) =>
                        setCalendar({
                          ...calendar,
                          posts: calendar.posts.map((post) =>
                            post.id === selected.id ? { ...post, date: event.target.value } : post,
                          ),
                        })
                      }
                    />
                  </label>
                  <label className="block text-sm font-medium">
                    Heure
                    <input
                      className="field mt-2 text-sm"
                      value={selected.suggestedTime}
                      onChange={(event) =>
                        setCalendar({
                          ...calendar,
                          posts: calendar.posts.map((post) =>
                            post.id === selected.id
                              ? { ...post, suggestedTime: event.target.value }
                              : post,
                          ),
                        })
                      }
                    />
                  </label>
                </div>
                <label className="block text-sm font-medium">
                  Réseau
                  <select
                    className="field mt-2 text-sm"
                    value={selected.network}
                    onChange={(event) =>
                      setCalendar({
                        ...calendar,
                        posts: calendar.posts.map((post) =>
                          post.id === selected.id
                            ? { ...post, network: event.target.value as CalendarNetwork }
                            : post,
                        ),
                      })
                    }
                  >
                    {CALENDAR_NETWORKS.map((network) => (
                      <option key={network}>{network}</option>
                    ))}
                  </select>
                </label>
                <label className="block text-sm font-medium">
                  Titre / sujet
                  <input
                    className="field mt-2 text-sm"
                    value={selected.subject}
                    onChange={(event) =>
                      setCalendar({
                        ...calendar,
                        posts: calendar.posts.map((post) =>
                          post.id === selected.id ? { ...post, subject: event.target.value } : post,
                        ),
                      })
                    }
                  />
                </label>
                <label className="block text-sm font-medium">
                  Texte
                  <textarea
                    className="field mt-2 text-sm"
                    rows={5}
                    value={selected.body}
                    onChange={(event) =>
                      setCalendar({
                        ...calendar,
                        posts: calendar.posts.map((post) =>
                          post.id === selected.id ? { ...post, body: event.target.value } : post,
                        ),
                      })
                    }
                  />
                </label>
                <label className="block text-sm font-medium">
                  Hashtags
                  <input
                    className="field mt-2 text-sm"
                    value={selected.hashtags}
                    onChange={(event) =>
                      setCalendar({
                        ...calendar,
                        posts: calendar.posts.map((post) =>
                          post.id === selected.id ? { ...post, hashtags: event.target.value } : post,
                        ),
                      })
                    }
                  />
                </label>
                <label className="block text-sm font-medium">
                  Statut
                  <select
                    className="field mt-2 text-sm"
                    value={selected.status}
                    onChange={(event) =>
                      setCalendar({
                        ...calendar,
                        posts: calendar.posts.map((post) =>
                          post.id === selected.id
                            ? { ...post, status: event.target.value as CalendarStatus }
                            : post,
                        ),
                      })
                    }
                  >
                    {CALENDAR_STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {CALENDAR_STATUS_LABELS[status]}
                      </option>
                    ))}
                  </select>
                </label>
                <p className="text-xs text-muted">
                  « Programmé » ne publie pas automatiquement sur Instagram, Facebook ou TikTok.
                </p>
                <div className="mobile-actions">
                  <button
                    type="button"
                    className="btn-primary w-full sm:w-auto"
                    disabled={saving}
                    onClick={() =>
                      savePost({
                        date: selected.date,
                        suggestedTime: selected.suggestedTime,
                        network: selected.network,
                        subject: selected.subject,
                        body: selected.body,
                        hashtags: selected.hashtags,
                        status: selected.status,
                        objective: selected.objective,
                        hook: selected.hook,
                        cta: selected.cta,
                        visualIdea: selected.visualIdea,
                        contentType: selected.contentType,
                      })
                    }
                  >
                    {saving ? "Enregistrement…" : "Enregistrer"}
                  </button>
                  <button type="button" className="btn-secondary w-full sm:w-auto" onClick={duplicatePost}>
                    Dupliquer
                  </button>
                  <button type="button" className="btn-secondary w-full sm:w-auto" onClick={deletePost}>
                    Supprimer
                  </button>
                  <button type="button" className="btn-secondary w-full sm:w-auto" onClick={improveSelected}>
                    Améliorer avec l&apos;IA
                  </button>
                </div>
                <div className="mt-2 space-y-2">
                  <p className="text-sm font-medium">Outils liés</p>
                  <div className="mobile-actions">
                    {toolLinkForPost(selected, calendar.brief.companyName).map((link) => (
                      <Link key={link.href} href={link.href} className="btn-secondary w-full sm:w-auto">
                        {link.label}
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      ) : null}
    </div>
  );
}
