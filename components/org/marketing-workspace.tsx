"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { type OrgRole } from "@/lib/org/limits";
import { ORGANIZATION_CHANGED_EVENT, orgFetch, parseOrgApiError } from "@/lib/org/org-api";
import { canOrgRole } from "@/lib/org/permissions";

type Campaign = {
  id: string;
  name: string;
  objective: string;
  description: string;
  status: string;
  establishmentId: string | null;
  startsOn: string | null;
  endsOn: string | null;
  updatedAt: string;
};

type Establishment = { id: string; name: string };

type Stats = {
  total: number;
  inProgress: number;
  completed: number;
  scheduled: number;
  draft: number;
  salesPerformance: null;
  salesNote: string;
};

const STATUS_LABEL: Record<string, string> = {
  draft: "Brouillon",
  to_prepare: "À préparer",
  scheduled: "Planifiée",
  in_progress: "En cours",
  completed: "Terminée",
  archived: "Archivée",
};

export function MarketingWorkspace() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [establishments, setEstablishments] = useState<Establishment[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [role, setRole] = useState<OrgRole | "">("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState("all");
  const [filterEstablishment, setFilterEstablishment] = useState("all");
  const [form, setForm] = useState({
    name: "",
    objective: "",
    description: "",
    establishmentId: "",
    startsOn: "",
    endsOn: "",
    status: "draft",
  });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [strategy, setStrategy] = useState<Record<string, unknown> | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const [campRes, estRes, orgRes] = await Promise.all([
      orgFetch("/api/marketing/campaigns"),
      orgFetch("/api/establishments"),
      orgFetch("/api/org"),
    ]);
    const campData = await campRes.json();
    const estData = await estRes.json();
    const orgData = await orgRes.json().catch(() => ({}));
    setLoading(false);
    if (orgRes.ok && orgData.organization?.role) {
      setRole(orgData.organization.role as OrgRole);
    } else {
      setRole("");
    }
    if (!campRes.ok) {
      setCampaigns([]);
      setEstablishments([]);
      setStats(null);
      setRole("");
      setStrategy(null);
      setError(parseOrgApiError(campRes.status, campData).error || "Accès marketing indisponible.");
      return;
    }
    setCampaigns(campData.campaigns ?? []);
    setStats(campData.stats ?? null);
    if (estRes.ok) setEstablishments(estData.establishments ?? []);
    else setEstablishments([]);
  }, []);

  const canWrite = role ? canOrgRole(role, "campaigns.write") : false;

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void load();
    });
    function onOrganizationChanged() {
      setCampaigns([]);
      setEstablishments([]);
      setStats(null);
      setRole("");
      setStrategy(null);
      void load();
    }
    window.addEventListener(ORGANIZATION_CHANGED_EVENT, onOrganizationChanged);
    return () => {
      cancelled = true;
      window.removeEventListener(ORGANIZATION_CHANGED_EVENT, onOrganizationChanged);
    };
  }, [load]);

  const visible = useMemo(() => {
    return campaigns.filter((campaign) => {
      if (filterStatus !== "all" && campaign.status !== filterStatus) return false;
      if (filterEstablishment !== "all" && campaign.establishmentId !== filterEstablishment) return false;
      return true;
    });
  }, [campaigns, filterStatus, filterEstablishment]);

  function resetForm() {
    setEditingId(null);
    setForm({
      name: "",
      objective: "",
      description: "",
      establishmentId: "",
      startsOn: "",
      endsOn: "",
      status: "draft",
    });
  }

  function startEdit(campaign: Campaign) {
    setEditingId(campaign.id);
    setForm({
      name: campaign.name,
      objective: campaign.objective,
      description: campaign.description,
      establishmentId: campaign.establishmentId ?? "",
      startsOn: campaign.startsOn ?? "",
      endsOn: campaign.endsOn ?? "",
      status: campaign.status === "archived" ? "draft" : campaign.status,
    });
    setInfo(`Modification de « ${campaign.name} »`);
  }

  async function saveCampaign(event: FormEvent) {
    event.preventDefault();
    const payload = {
      name: form.name,
      objective: form.objective,
      description: form.description,
      establishmentId: form.establishmentId || null,
      startsOn: form.startsOn || null,
      endsOn: form.endsOn || null,
      status: form.status,
    };
    const response = await orgFetch(
      editingId ? `/api/marketing/campaigns/${editingId}` : "/api/marketing/campaigns",
      {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      },
    );
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || (editingId ? "Modification impossible." : "Création impossible."));
      return;
    }
    resetForm();
    setInfo(editingId ? "Campagne mise à jour." : "Campagne créée.");
    await load();
  }

  async function duplicate(id: string) {
    const response = await orgFetch(`/api/marketing/campaigns/${id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "duplicate" }),
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "Duplication impossible.");
      return;
    }
    await load();
  }

  async function archive(id: string) {
    if (!confirm("Archiver cette campagne ?")) return;
    const response = await orgFetch(`/api/marketing/campaigns/${id}`, {
      method: "DELETE",
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "Archivage impossible.");
      return;
    }
    await load();
  }

  async function runStrategy(event: FormEvent) {
    event.preventDefault();
    const est = establishments.find((item) => item.id === form.establishmentId);
    const response = await orgFetch("/api/marketing/strategy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        objective: form.objective || "Faire venir en boutique",
        establishmentName: est?.name || "votre magasin",
        period: form.startsOn || "ce mois",
        sector: "commerce de proximité",
      }),
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "Suggestions indisponibles.");
      return;
    }
    setStrategy(data.suggestions);
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <section className="surface-card p-5 md:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-turquoise">Business</p>
        <h1 className="page-title mt-1 font-display">Marketing</h1>
        <p className="mt-3 text-sm text-muted">
          Centralisez campagnes, opérations commerciales et suggestions stratégiques par établissement.
          Aucune statistique de vente inventée.
        </p>
        {error ? <p className="mt-4 text-sm text-rose-300">{error}</p> : null}
        {info ? <p className="mt-4 text-sm text-turquoise">{info}</p> : null}
      </section>

      {stats ? (
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["Campagnes", stats.total],
            ["En cours", stats.inProgress],
            ["Planifiées", stats.scheduled],
            ["Terminées", stats.completed],
          ].map(([label, value]) => (
            <div key={String(label)} className="surface-card p-4">
              <p className="text-xs uppercase tracking-[0.14em] text-muted">{label}</p>
              <p className="mt-2 font-display text-3xl">{value}</p>
            </div>
          ))}
          <div className="surface-card p-4 sm:col-span-2 lg:col-span-4">
            <p className="text-xs uppercase tracking-[0.14em] text-muted">Performances de vente</p>
            <p className="mt-2 text-sm text-muted">{stats.salesNote}</p>
          </div>
        </section>
      ) : null}

      <section className="surface-card p-5 md:p-6">
        <div className="grid gap-3 sm:grid-cols-2">
          <select className="field text-sm" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
            <option value="all">Tous statuts</option>
            {Object.entries(STATUS_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <select
            className="field text-sm"
            value={filterEstablishment}
            onChange={(e) => setFilterEstablishment(e.target.value)}
          >
            <option value="all">Tous établissements</option>
            {establishments.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-4 space-y-3">
          {loading ? <p className="text-sm text-muted">Chargement…</p> : null}
          {!loading && !error && !visible.length ? (
            <p className="rounded-2xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
              Aucune campagne pour ces filtres.
            </p>
          ) : null}
          {visible.map((campaign) => (
            <div key={campaign.id} className="rounded-2xl border border-line bg-white/5 p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="font-medium">{campaign.name}</p>
                  <p className="mt-1 text-xs text-muted">
                    {STATUS_LABEL[campaign.status] ?? campaign.status}
                    {campaign.startsOn ? ` · ${campaign.startsOn}` : ""}
                    {campaign.endsOn ? ` → ${campaign.endsOn}` : ""}
                  </p>
                  <p className="mt-2 text-sm text-muted">{campaign.objective || campaign.description}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {canWrite && campaign.status !== "archived" ? (
                    <button type="button" className="btn-secondary text-xs" onClick={() => startEdit(campaign)}>
                      Modifier
                    </button>
                  ) : null}
                  {canWrite ? (
                    <button type="button" className="btn-secondary text-xs" onClick={() => void duplicate(campaign.id)}>
                      Dupliquer
                    </button>
                  ) : null}
                  {canWrite && campaign.status !== "archived" ? (
                    <button type="button" className="btn-secondary text-xs" onClick={() => void archive(campaign.id)}>
                      Archiver
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {canWrite ? (
      <section className="surface-card p-5 md:p-6">
        <h2 className="font-display text-xl">
          {editingId ? "Modifier la campagne" : "Nouvelle campagne"}
        </h2>
        <form onSubmit={saveCampaign} className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="text-sm sm:col-span-2">
            Nom
            <input
              required
              className="field mt-1 text-sm"
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
            />
          </label>
          <label className="text-sm sm:col-span-2">
            Objectif
            <input
              className="field mt-1 text-sm"
              value={form.objective}
              onChange={(event) => setForm({ ...form, objective: event.target.value })}
            />
          </label>
          <label className="text-sm">
            Établissement
            <select
              className="field mt-1 text-sm"
              value={form.establishmentId}
              onChange={(event) => setForm({ ...form, establishmentId: event.target.value })}
            >
              <option value="">—</option>
              {establishments.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            Statut
            <select
              className="field mt-1 text-sm"
              value={form.status}
              onChange={(event) => setForm({ ...form, status: event.target.value })}
            >
              {Object.entries(STATUS_LABEL)
                .filter(([value]) => value !== "archived")
                .map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
            </select>
          </label>
          <label className="text-sm">
            Début
            <input
              type="date"
              className="field mt-1 text-sm"
              value={form.startsOn}
              onChange={(event) => setForm({ ...form, startsOn: event.target.value })}
            />
          </label>
          <label className="text-sm">
            Fin
            <input
              type="date"
              className="field mt-1 text-sm"
              value={form.endsOn}
              onChange={(event) => setForm({ ...form, endsOn: event.target.value })}
            />
          </label>
          <label className="text-sm sm:col-span-2">
            Description
            <textarea
              className="field mt-1 text-sm"
              rows={3}
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
            />
          </label>
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <button type="submit" className="btn-primary">
              {editingId ? "Enregistrer" : "Créer"}
            </button>
            {editingId ? (
              <button type="button" className="btn-secondary" onClick={resetForm}>
                Annuler
              </button>
            ) : null}
            <button
              type="button"
              className="btn-secondary"
              onClick={() => void runStrategy({ preventDefault() {} } as FormEvent)}
            >
              Suggestions stratégie
            </button>
          </div>
        </form>
        {strategy ? (
          <div className="mt-4 rounded-2xl border border-line bg-white/5 p-4 text-sm">
            <p className="font-medium">Suggestions (modèle local — pas d&apos;IA payante)</p>
            <ul className="mt-3 space-y-2 text-muted">
              {Object.entries(strategy).map(([key, value]) => (
                <li key={key}>
                  <span className="font-semibold text-ink">{key}</span>
                  <span className="mt-1 block whitespace-pre-wrap text-xs">
                    {typeof value === "string" ? value : JSON.stringify(value, null, 2)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>
      ) : role ? (
        <p className="rounded-2xl border border-line bg-white/5 p-4 text-sm text-muted">
          Lecture seule — votre rôle ({role}) ne permet pas de créer ou modifier des campagnes.
        </p>
      ) : null}

      <p className="text-sm">
        <Link href="/outils/calendrier" className="font-semibold text-accent">
          Ouvrir le calendrier marketing →
        </Link>
      </p>
    </div>
  );
}
