"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { fetchAccount, type Account } from "@/lib/account";
import { orgFetch } from "@/lib/org/org-api";
import {
  CAMPAIGN_BRIEF_STORAGE_KEY,
  EMPTY_CAMPAIGN_BRIEF,
  campaignBriefReady,
  campaignSuggestions,
  campaignToolLinks,
  normalizeCampaignBrief,
  type CampaignBrief,
} from "@/lib/campaign-brief";
import {
  campaignFromSaved,
  readCampaignLibrary,
  removeCampaign,
  upsertCampaign,
  writeCampaignLibrary,
  type SavedCampaign,
} from "@/lib/campaign-library";
import { planAllows } from "@/lib/catalog";

type OrgCampaign = {
  id: string;
  name: string;
  objective: string;
  description: string;
  status: string;
};

function ownerKey(account: Account | null) {
  return account?.email?.trim().toLowerCase() || "anonymous";
}

function readSessionBrief(): CampaignBrief {
  if (typeof window === "undefined") return EMPTY_CAMPAIGN_BRIEF;
  try {
    const raw = window.sessionStorage.getItem(CAMPAIGN_BRIEF_STORAGE_KEY);
    if (!raw) return EMPTY_CAMPAIGN_BRIEF;
    return normalizeCampaignBrief(JSON.parse(raw) as CampaignBrief);
  } catch {
    return EMPTY_CAMPAIGN_BRIEF;
  }
}

export function CampaignBuilder() {
  const [brief, setBrief] = useState<CampaignBrief>(() => readSessionBrief());
  const [account, setAccount] = useState<Account | null>(null);
  const [library, setLibrary] = useState<SavedCampaign[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [orgCampaigns, setOrgCampaigns] = useState<OrgCampaign[]>([]);
  const [persistNotice, setPersistNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [accountLoaded, setAccountLoaded] = useState(false);

  useEffect(() => {
    void fetchAccount()
      .then((next) => {
        setAccount(next);
        setBrief((current) =>
          normalizeCampaignBrief({
            ...current,
            commerce: current.commerce || next?.shopName || "",
          }),
        );
        if (next?.email) {
          setLibrary(readCampaignLibrary(window.localStorage, next.email));
        }
      })
      .finally(() => setAccountLoaded(true));
  }, []);

  const normalized = useMemo(() => normalizeCampaignBrief(brief), [brief]);
  const links = useMemo(() => campaignToolLinks(normalized), [normalized]);
  const tips = useMemo(() => campaignSuggestions(normalized), [normalized]);
  const canSave = Boolean(account?.isAdmin) || (account ? planAllows(account.plan, "premium") : false);
  const canBusiness = Boolean(account?.isAdmin) || (account ? planAllows(account.plan, "business") : false);

  useEffect(() => {
    if (!canBusiness) return;
    let active = true;
    void orgFetch("/api/marketing/campaigns")
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!active) return;
        if (!response.ok) {
          setOrgCampaigns([]);
          return;
        }
        const rows = Array.isArray(data.campaigns) ? data.campaigns : [];
        setOrgCampaigns(
          rows.map((row: Record<string, unknown>) => ({
            id: String(row.id ?? ""),
            name: String(row.name ?? ""),
            objective: String(row.objective ?? ""),
            description: String(row.description ?? ""),
            status: String(row.status ?? ""),
          })),
        );
      })
      .catch(() => {
        if (active) setOrgCampaigns([]);
      });
    return () => {
      active = false;
    };
  }, [canBusiness]);

  function persistLocal(next: CampaignBrief, id?: string | null, orgCampaignId?: string) {
    const owner = ownerKey(account);
    const campaigns = upsertCampaign(readCampaignLibrary(window.localStorage, owner), next, {
      id: id ?? undefined,
      source: orgCampaignId ? "business" : "device",
      orgCampaignId,
    });
    writeCampaignLibrary(window.localStorage, owner, campaigns);
    setLibrary(campaigns);
    window.sessionStorage.setItem(CAMPAIGN_BRIEF_STORAGE_KEY, JSON.stringify(next));
    return campaigns[0] ?? null;
  }

  function openCampaign(saved: SavedCampaign) {
    setEditingId(saved.id);
    setBrief(campaignFromSaved(saved));
    setPersistNotice("Campagne rouverte. Modifiez le brief puis enregistrez.");
    setError("");
  }

  function deleteCampaign(id: string) {
    const owner = ownerKey(account);
    const next = removeCampaign(readCampaignLibrary(window.localStorage, owner), id);
    writeCampaignLibrary(window.localStorage, owner, next);
    setLibrary(next);
    if (editingId === id) {
      setEditingId(null);
      setBrief(normalizeCampaignBrief({ ...EMPTY_CAMPAIGN_BRIEF, commerce: account?.shopName || "" }));
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const next = normalizeCampaignBrief(brief);
    setBrief(next);
    setError("");
    setPersistNotice("");
    if (!campaignBriefReady(next)) {
      setError("Indiquez au minimum le commerce, le produit et l'objectif.");
      return;
    }
    if (!canSave) {
      setError("L'enregistrement des campagnes commence avec Premium.");
      return;
    }

    const saved = persistLocal(next, editingId);
    setEditingId(saved?.id ?? editingId);

    if (!canBusiness) {
      setPersistNotice(
        "Campagne enregistrée sur cet appareil. Vous pourrez la retrouver et la modifier ici. L'enregistrement d'équipe reste réservé à Business.",
      );
      return;
    }

    setBusy(true);
    try {
      const existing = library.find((item) => item.id === (saved?.id ?? editingId));
      const orgId = existing?.orgCampaignId;
      const payload = {
        name: `${next.produit} — ${next.commerce}`.slice(0, 80),
        objective: next.objectif,
        description: [
          `Produit : ${next.produit}`,
          next.publicCible ? `Public : ${next.publicCible}` : "",
          next.periode ? `Période : ${next.periode}` : "",
          next.budget ? `Budget indicatif : ${next.budget}` : "",
        ]
          .filter(Boolean)
          .join("\n"),
        status: "to_prepare",
      };
      const response = await orgFetch(orgId ? `/api/marketing/campaigns/${orgId}` : "/api/marketing/campaigns", {
        method: orgId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setPersistNotice(
          typeof data.error === "string"
            ? `${data.error} La campagne reste enregistrée sur cet appareil.`
            : "Enregistrement Business impossible. La campagne reste enregistrée sur cet appareil.",
        );
        return;
      }
      const createdId =
        typeof data.campaign?.id === "string" ? data.campaign.id : orgId;
      persistLocal(next, saved?.id ?? editingId, createdId);
      setPersistNotice("Campagne enregistrée sur cet appareil et dans l'espace Business.");
    } catch {
      setPersistNotice("Enregistrement Business impossible. La campagne reste enregistrée sur cet appareil.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="surface-card p-5 md:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-turquoise">Campaign Studio</p>
        <h1 className="page-title mt-1 font-display">Préparer, enregistrer et modifier une campagne</h1>
        <p className="mt-3 text-sm leading-6 text-muted">
          Un seul brief alimente visuels, affiches, textes d&apos;accompagnement et planning. Aucune
          statistique de vente n&apos;est inventée. Premium, Pro et Business peuvent enregistrer une
          campagne personnelle sur cet appareil. Le suivi d&apos;équipe Business reste en développement.
        </p>
        <form onSubmit={onSubmit} className="mt-6 grid gap-4 md:grid-cols-2">
          {(
            [
              ["commerce", "Commerce", true],
              ["produit", "Produit", true],
              ["objectif", "Objectif", true],
              ["budget", "Budget éventuel", false],
              ["periode", "Période", false],
              ["publicCible", "Public cible", false],
            ] as const
          ).map(([key, label, required]) => (
            <label key={key} className="block text-sm font-medium">
              {label}
              <input
                className="field mt-2"
                value={brief[key]}
                required={required}
                onChange={(event) => setBrief((current) => ({ ...current, [key]: event.target.value }))}
              />
            </label>
          ))}
          <div className="md:col-span-2 flex flex-col gap-3 sm:flex-row">
            <button type="submit" className="btn-primary" disabled={busy || !canSave}>
              {busy ? "Enregistrement…" : editingId ? "Mettre à jour la campagne" : "Enregistrer la campagne"}
            </button>
            {editingId ? (
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setEditingId(null);
                  setBrief(normalizeCampaignBrief({ ...EMPTY_CAMPAIGN_BRIEF, commerce: account?.shopName || "" }));
                  setPersistNotice("");
                }}
              >
                Nouvelle campagne
              </button>
            ) : null}
          </div>
        </form>
        {!accountLoaded ? <p className="mt-3 text-sm text-muted">Chargement de votre offre…</p> : null}
        {accountLoaded && !canSave ? (
          <p className="mt-3 text-sm text-warm">Campaign Studio s&apos;enregistre à partir de Premium.</p>
        ) : null}
        {error ? (
          <p className="mt-3 text-sm text-warm" role="alert">
            {error}
          </p>
        ) : null}
        {persistNotice ? <p className="mt-3 text-sm text-muted">{persistNotice}</p> : null}
        {account?.previewSimulation ? (
          <p className="mt-2 text-sm text-warm">
            Preview : les générations ouvertes ensuite restent des simulations, sans crédit débité.
          </p>
        ) : null}
      </section>

      <section className="surface-card p-5">
        <h2 className="font-display text-2xl">Campagnes enregistrées</h2>
        {library.length === 0 ? (
          <p className="mt-3 text-sm text-muted">Aucune campagne personnelle pour le moment.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {library.map((item) => (
              <li key={item.id} className="rounded-2xl border border-line bg-white/5 p-4">
                <p className="text-xs uppercase tracking-[0.14em] text-muted">
                  {item.source === "business" ? "Appareil + Business" : "Cet appareil"}
                </p>
                <p className="mt-1 font-semibold">
                  {item.produit} — {item.commerce}
                </p>
                <p className="mt-1 text-sm text-muted">{item.objectif}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" className="btn-secondary" onClick={() => openCampaign(item)}>
                    Modifier
                  </button>
                  <button type="button" className="btn-secondary" onClick={() => deleteCampaign(item.id)}>
                    Retirer
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {canBusiness ? (
        <section className="surface-card p-5">
          <h2 className="font-display text-2xl">Campagnes d&apos;équipe</h2>
          {orgCampaigns.length === 0 ? (
            <p className="mt-3 text-sm text-muted">
              Aucune campagne d&apos;équipe chargée. L&apos;espace Business doit être disponible.
            </p>
          ) : (
            <ul className="mt-4 space-y-3">
              {orgCampaigns.map((item) => (
                <li key={item.id} className="rounded-2xl border border-line bg-white/5 p-4">
                  <p className="font-semibold">{item.name}</p>
                  <p className="mt-1 text-sm text-muted">{item.objective || item.status}</p>
                </li>
              ))}
            </ul>
          )}
          <Link href="/marketing" className="mt-4 inline-block text-sm font-semibold text-electric">
            Ouvrir le suivi d&apos;équipe →
          </Link>
        </section>
      ) : null}

      {campaignBriefReady(normalized) ? (
        <>
          <section className="grid gap-4 md:grid-cols-2">
            {links.map((link) => {
              const allowed =
                Boolean(account?.isAdmin) || (account ? planAllows(account.plan, link.minPlan) : false);
              return (
                <Link
                  key={link.id}
                  href={allowed ? link.href : "/tarifs"}
                  className="surface-card surface-card-hover p-5"
                >
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-violet">
                    {allowed ? "Outil relié" : `Dès ${link.minPlan}`}
                  </p>
                  <h2 className="mt-2 font-display text-2xl">{link.label}</h2>
                  <p className="mt-2 text-sm leading-6 text-muted">{link.detail}</p>
                </Link>
              );
            })}
          </section>
          <section className="surface-card p-5">
            <h2 className="font-display text-2xl">Suggestions marketing</h2>
            <ul className="mt-3 space-y-2 text-sm leading-6 text-muted">
              {tips.map((tip) => (
                <li key={tip}>{tip}</li>
              ))}
            </ul>
          </section>
        </>
      ) : null}
    </div>
  );
}
