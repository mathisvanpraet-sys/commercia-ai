"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { BUSINESS_ORG_LIMITS, type OrgRole } from "@/lib/org/limits";
import { ORGANIZATION_CHANGED_EVENT, orgFetch, parseOrgApiError, readConfirmedOrganizationId } from "@/lib/org/org-api";
import { canOrgRole } from "@/lib/org/permissions";
import {
  readActiveEstablishment,
  writeActiveEstablishment,
  type ActiveEstablishmentSnapshot,
} from "@/lib/org/establishment-context";

type Establishment = {
  id: string;
  name: string;
  address: string;
  postalCode: string;
  city: string;
  phone: string;
  email: string;
  description: string;
  commercialInfo: string;
  sector: string;
  brandPrimary: string;
  brandSecondary: string;
  isPrimary: boolean;
  archivedAt: string | null;
  createdAt: string;
};

export function EstablishmentsWorkspace() {
  const [items, setItems] = useState<Establishment[]>([]);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [loading, setLoading] = useState(true);
  const [role, setRole] = useState<OrgRole | "">("");
  const [query, setQuery] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: "",
    address: "",
    postalCode: "",
    city: "",
    phone: "",
    email: "",
    sector: "",
    description: "",
    commercialInfo: "",
    brandPrimary: "#0f172a",
    brandSecondary: "#38bdf8",
  });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [organizationId, setOrganizationId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const [estRes, orgRes] = await Promise.all([
      orgFetch(`/api/establishments?archived=${showArchived ? "1" : "0"}`),
      orgFetch("/api/org"),
    ]);
    const data = await estRes.json();
    const orgData = await orgRes.json().catch(() => ({}));
    setLoading(false);
    if (orgRes.ok && orgData.organization?.role) {
      setRole(orgData.organization.role as OrgRole);
      setOrganizationId(typeof orgData.organization.id === "string" ? orgData.organization.id : null);
    } else {
      setRole("");
      setOrganizationId(null);
    }
    if (!estRes.ok) {
      const parsed = parseOrgApiError(estRes.status, data);
      const fix =
        typeof data.diag?.fixSql === "string"
          ? ` → appliquer ${data.diag.fixSql} sur Preview`
          : data.code === "org_service_role_grant_missing"
            ? " → appliquer supabase/fix-org-service-role-grants-v1.sql sur Preview"
            : "";
      setItems([]);
      setActiveId(null);
      setError((parsed.error || "Chargement impossible.") + fix);
      return;
    }
    setItems(data.establishments ?? []);
  }, [showArchived]);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      void load();
      const current = readActiveEstablishment(readConfirmedOrganizationId());
      setActiveId(current?.id ?? null);
    });
    function onOrganizationChanged() {
      setItems([]);
      setRole("");
      setOrganizationId(null);
      setActiveId(null);
      void load();
    }
    window.addEventListener(ORGANIZATION_CHANGED_EVENT, onOrganizationChanged);
    return () => {
      cancelled = true;
      window.removeEventListener(ORGANIZATION_CHANGED_EVENT, onOrganizationChanged);
    };
  }, [load]);

  const canWrite = role ? canOrgRole(role, "establishments.write") : false;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.city.toLowerCase().includes(q) ||
        item.sector.toLowerCase().includes(q),
    );
  }, [items, query]);

  function selectActive(item: Establishment) {
    const snapshot: ActiveEstablishmentSnapshot = {
      id: item.id,
      name: item.name,
      city: item.city,
      sector: item.sector,
      brandPrimary: item.brandPrimary,
      brandSecondary: item.brandSecondary,
      commercialInfo: item.commercialInfo,
      organizationId: organizationId ?? undefined,
    };
    writeActiveEstablishment(snapshot);
    setActiveId(item.id);
    setInfo(`Établissement actif : ${item.name}`);
  }

  function resetForm() {
    setEditingId(null);
    setForm({
      name: "",
      address: "",
      postalCode: "",
      city: "",
      phone: "",
      email: "",
      sector: "",
      description: "",
      commercialInfo: "",
      brandPrimary: "#0f172a",
      brandSecondary: "#38bdf8",
    });
  }

  function startEdit(item: Establishment) {
    setEditingId(item.id);
    setForm({
      name: item.name,
      address: item.address,
      postalCode: item.postalCode,
      city: item.city,
      phone: item.phone,
      email: item.email,
      sector: item.sector,
      description: item.description,
      commercialInfo: item.commercialInfo,
      brandPrimary: item.brandPrimary || "#0f172a",
      brandSecondary: item.brandSecondary || "#38bdf8",
    });
    setInfo(`Modification de « ${item.name} »`);
    window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
  }

  async function saveEstablishment(event: FormEvent) {
    event.preventDefault();
    setError("");
    const response = await orgFetch(editingId ? `/api/establishments/${editingId}` : "/api/establishments", {
      method: editingId ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || (editingId ? "Modification impossible." : "Création impossible."));
      return;
    }
    if (editingId && activeId === editingId && data.establishment) {
      selectActive(data.establishment as Establishment);
    }
    resetForm();
    setInfo(editingId ? "Établissement mis à jour." : "Établissement créé.");
    await load();
  }

  async function archive(id: string) {
    if (!confirm("Archiver cet établissement ?")) return;
    const response = await orgFetch(`/api/establishments/${id}`, {
      method: "DELETE",
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "Archivage impossible.");
      return;
    }
    if (activeId === id) {
      writeActiveEstablishment(null);
      setActiveId(null);
    }
    await load();
  }

  async function setAsPrimary(id: string) {
    if (!confirm("Désigner cet établissement comme principal de l'organisation ?")) return;
    setError("");
    const response = await orgFetch(`/api/establishments/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isPrimary: true }),
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "Impossible de définir le principal.");
      return;
    }
    setInfo("Établissement principal mis à jour.");
    await load();
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <section className="surface-card p-5 md:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-turquoise">Business</p>
        <h1 className="page-title mt-1 font-display">Établissements</h1>
        <p className="mt-3 text-sm text-muted">
          Gérez plusieurs magasins. L&apos;établissement actif personnalise les outils IA (nom, secteur,
          identité). Limite {BUSINESS_ORG_LIMITS.maxEstablishments} établissements actifs.
          {role ? ` · votre rôle : ${role}` : null}
        </p>
        {role && !canWrite ? (
          <p className="mt-3 rounded-2xl border border-line bg-white/5 p-3 text-xs text-muted">
            Lecture seule pour votre rôle. La création / modification / archivage est réservée aux
            administrateurs et au propriétaire.
          </p>
        ) : null}
        {error ? <p className="mt-4 text-sm text-rose-300">{error}</p> : null}
        {info ? <p className="mt-4 text-sm text-turquoise">{info}</p> : null}
        <p className="mt-4 text-sm">
          <Link href="/dashboard" className="font-semibold text-accent">
            ← Tableau de bord
          </Link>
        </p>
      </section>

      <section className="surface-card p-5 md:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <input
            className="field text-sm sm:flex-1"
            placeholder="Rechercher un magasin…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <label className="flex items-center gap-2 text-sm text-muted">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(event) => setShowArchived(event.target.checked)}
            />
            Inclure archivés
          </label>
        </div>

        <div className="mt-4 grid gap-3">
          {loading ? <p className="text-sm text-muted">Chargement…</p> : null}
          {!loading && !error && !filtered.length ? (
            <p className="rounded-2xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
              Aucun établissement. Créez le premier magasin ci-dessous.
            </p>
          ) : null}
          {filtered.map((item) => (
            <div
              key={item.id}
              className={`rounded-2xl border p-4 ${
                activeId === item.id ? "border-accent bg-accent-soft/30" : "border-line bg-white/5"
              }`}
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="font-medium">
                    {item.name}
                    {item.isPrimary ? (
                      <span className="ml-2 text-xs font-semibold text-turquoise">Principal</span>
                    ) : null}
                    {item.archivedAt ? (
                      <span className="ml-2 text-xs text-muted">Archivé</span>
                    ) : null}
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    {[item.address, item.postalCode, item.city].filter(Boolean).join(", ") || "Adresse non renseignée"}
                  </p>
                  <p className="mt-1 text-xs text-muted">{item.sector || "Secteur non renseigné"}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {!item.archivedAt ? (
                    <button type="button" className="btn-primary text-xs" onClick={() => selectActive(item)}>
                      {activeId === item.id ? "Actif" : "Sélectionner"}
                    </button>
                  ) : null}
                  {canWrite && !item.archivedAt ? (
                    <button type="button" className="btn-secondary text-xs" onClick={() => startEdit(item)}>
                      Modifier
                    </button>
                  ) : null}
                  {canWrite && !item.isPrimary && !item.archivedAt ? (
                    <button
                      type="button"
                      className="btn-secondary text-xs"
                      onClick={() => void setAsPrimary(item.id)}
                    >
                      Définir principal
                    </button>
                  ) : null}
                  {canWrite && !item.isPrimary && !item.archivedAt ? (
                    <button type="button" className="btn-secondary text-xs" onClick={() => void archive(item.id)}>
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
          {editingId ? "Modifier l'établissement" : "Ajouter un établissement"}
        </h2>
        <form onSubmit={saveEstablishment} className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="text-sm sm:col-span-2">
            Nom commercial
            <input
              required
              className="field mt-1 text-sm"
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
            />
          </label>
          <label className="text-sm sm:col-span-2">
            Adresse
            <input
              className="field mt-1 text-sm"
              value={form.address}
              onChange={(event) => setForm({ ...form, address: event.target.value })}
            />
          </label>
          <label className="text-sm">
            Code postal
            <input
              className="field mt-1 text-sm"
              value={form.postalCode}
              onChange={(event) => setForm({ ...form, postalCode: event.target.value })}
            />
          </label>
          <label className="text-sm">
            Ville
            <input
              className="field mt-1 text-sm"
              value={form.city}
              onChange={(event) => setForm({ ...form, city: event.target.value })}
            />
          </label>
          <label className="text-sm">
            Téléphone
            <input
              className="field mt-1 text-sm"
              value={form.phone}
              onChange={(event) => setForm({ ...form, phone: event.target.value })}
            />
          </label>
          <label className="text-sm">
            E-mail
            <input
              className="field mt-1 text-sm"
              value={form.email}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
            />
          </label>
          <label className="text-sm sm:col-span-2">
            Secteur
            <input
              className="field mt-1 text-sm"
              value={form.sector}
              onChange={(event) => setForm({ ...form, sector: event.target.value })}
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
          <label className="text-sm sm:col-span-2">
            Informations commerciales
            <textarea
              className="field mt-1 text-sm"
              rows={3}
              value={form.commercialInfo}
              onChange={(event) => setForm({ ...form, commercialInfo: event.target.value })}
            />
          </label>
          <label className="text-sm">
            Couleur principale
            <input
              type="color"
              className="field mt-1 h-10 w-full text-sm"
              value={form.brandPrimary}
              onChange={(event) => setForm({ ...form, brandPrimary: event.target.value })}
            />
          </label>
          <label className="text-sm">
            Couleur secondaire
            <input
              type="color"
              className="field mt-1 h-10 w-full text-sm"
              value={form.brandSecondary}
              onChange={(event) => setForm({ ...form, brandSecondary: event.target.value })}
            />
          </label>
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <button type="submit" className="btn-primary">
              {editingId ? "Enregistrer" : "Créer l'établissement"}
            </button>
            {editingId ? (
              <button type="button" className="btn-secondary" onClick={resetForm}>
                Annuler
              </button>
            ) : null}
          </div>
        </form>
      </section>
      ) : null}
    </div>
  );
}
