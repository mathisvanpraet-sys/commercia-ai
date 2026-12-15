"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { fetchAccount, type Account } from "@/lib/account";
import { AppShell } from "@/components/app-shell";
import { PlanGate } from "@/components/plan-gate";
import type { OrgRole } from "@/lib/org/limits";

type Connection = { id: string; shopDomain: string; scope: string; connectedAt: string };
type Product = {
  id: string;
  title: string;
  description: string;
  status: string;
  price: string | null;
  imageUrl: string | null;
};
type Preview = {
  before: { title: string; description: string };
  after: { title: string; description: string };
  changes: string[];
  paidAiUsed: boolean;
  notice: string;
};

export function ShopifyWorkspace() {
  const search = useSearchParams();
  const [account, setAccount] = useState<Account | null>(null);
  const [orgRole, setOrgRole] = useState<OrgRole | "">("");
  const [shop, setShop] = useState("");
  const [appConfigured, setAppConfigured] = useState(false);
  const [tableReady, setTableReady] = useState(true);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [selected, setSelected] = useState<Product | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);
  const [migrationHint, setMigrationHint] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    const response = await fetch("/api/shopify/status", { credentials: "same-origin" });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      setError(typeof data.error === "string" ? data.error : "Statut Shopify indisponible.");
      return;
    }
    setAppConfigured(Boolean(data.appConfigured));
    setTableReady(Boolean(data.tableReady));
    setConnections(data.connections ?? []);
    setMigrationHint(typeof data.migrationHint === "string" ? data.migrationHint : null);
  }, []);

  useEffect(() => {
    void fetchAccount().then(setAccount);
    void fetch("/api/org", { credentials: "same-origin" })
      .then((r) => r.json())
      .then((data) => {
        if (data.organization?.role) setOrgRole(data.organization.role as OrgRole);
      })
      .catch(() => undefined);
    void loadStatus();
    const flag = search.get("shopify");
    if (flag === "connected") setInfo("Boutique connectée. Les jetons restent côté serveur.");
    if (flag && flag !== "connected") setError(`Connexion Shopify : ${flag}`);
  }, [loadStatus, search]);

  const canManageConnection = orgRole === "owner" || orgRole === "admin";

  async function connect(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const response = await fetch("/api/shopify/install", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shop }),
    });
    const data = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) {
      setError(typeof data.error === "string" ? data.error : "Installation impossible.");
      return;
    }
    if (typeof data.installUrl === "string") {
      window.location.assign(data.installUrl);
    }
  }

  async function loadProducts(connectionId: string) {
    setBusy(true);
    setError("");
    const qs = connectionId
      ? `?connectionId=${encodeURIComponent(connectionId)}`
      : "";
    const response = await fetch(`/api/shopify/products${qs}`, {
      credentials: "same-origin",
    });
    const data = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) {
      setError(typeof data.error === "string" ? data.error : "Lecture produits impossible.");
      return;
    }
    setProducts(data.products ?? []);
    setInfo(typeof data.notice === "string" ? data.notice : "Produits chargés.");
  }

  async function disconnect(connectionId: string) {
    if (!confirm("Déconnecter cette boutique ?")) return;
    setBusy(true);
    const response = await fetch("/api/shopify/disconnect", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ connectionId }),
    });
    setBusy(false);
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      setError(typeof data.error === "string" ? data.error : "Déconnexion impossible.");
      return;
    }
    setProducts([]);
    setSelected(null);
    setPreview(null);
    await loadStatus();
  }

  async function runPreview(product: Product) {
    setBusy(true);
    setError("");
    setSelected(product);
    const response = await fetch("/api/shopify/preview", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: product.title,
        description: product.description,
        productId: product.id,
        shopDomain: connections[0]?.shopDomain ?? "",
      }),
    });
    const data = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) {
      setError(typeof data.error === "string" ? data.error : "Prévisualisation impossible.");
      return;
    }
    setPreview(data.preview);
    setInfo(data.preview?.notice ?? "Prévisualisation prête.");
  }

  async function requestPublish() {
    if (!selected || !preview) return;
    if (
      !confirm(
        "Confirmer l'envoi vers Shopify ? (Bloqué tant que SHOPIFY_PUBLISH_ENABLED / SHOPIFY_LIVE_WRITE ≠ 1.)",
      )
    ) {
      return;
    }
    const phrase = window.prompt(
      'Pour confirmer, saisissez exactement : PUBLIER SUR SHOPIFY',
      "",
    );
    if (phrase === null) return;
    setBusy(true);
    const response = await fetch("/api/shopify/publish", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        confirm: true,
        confirmPhrase: phrase,
        productId: selected.id,
        title: preview.after.title,
        description: preview.after.description,
        shopDomain: connections[0]?.shopDomain ?? "",
        connectionId: connections[0]?.id ?? "",
      }),
    });
    const data = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok || data.published !== true) {
      setError(
        typeof data.error === "string"
          ? data.error
          : "Publication non effectuée (aucune écriture boutique confirmée).",
      );
      return;
    }
    setInfo("Publication confirmée par Shopify.");
  }

  // App secrets unlock the workspace; tableReady still gates OAuth connect.
  const runtimeReady = appConfigured;
  const workspace = (
      <div className="mx-auto max-w-3xl space-y-6">
        <section className="surface-card p-5 md:p-8">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-turquoise">Business</p>
          <h1 className="page-title mt-1 font-display">Shopify</h1>
          <p className="mt-3 text-sm text-muted">
            OAuth officiel. Jetons chiffrés serveur. Prévisualisation obligatoire avant toute
            écriture. Publication live verrouillée (`SHOPIFY_PUBLISH_ENABLED`).
          </p>
          <p className="mt-2 text-xs text-muted">
            App configurée : {appConfigured ? "oui" : "non"} · Table connexions :{" "}
            {tableReady ? "oui" : "non"}
          </p>
          {migrationHint ? (
            <p className="mt-3 rounded-2xl border border-line bg-white/5 p-3 text-xs text-muted">
              {migrationHint}
            </p>
          ) : null}
          {error ? <p className="mt-4 text-sm text-rose-300">{error}</p> : null}
          {info ? <p className="mt-4 text-sm text-turquoise">{info}</p> : null}
        </section>

        {canManageConnection ? (
        <form onSubmit={connect} className="surface-card flex flex-col gap-3 p-5 md:flex-row md:items-end md:p-6">
          <label className="flex-1 text-sm">
            Domaine boutique
            <input
              className="field mt-1 text-sm"
              placeholder="ma-boutique.myshopify.com"
              value={shop}
              onChange={(e) => setShop(e.target.value)}
              required
            />
          </label>
          <button
            type="submit"
            className="btn-primary disabled:opacity-60"
            disabled={busy || !appConfigured || !tableReady}
          >
            Connecter via OAuth
          </button>
        </form>
        ) : orgRole ? (
          <p className="rounded-2xl border border-line bg-white/5 p-4 text-sm text-muted">
            Connexion / déconnexion Shopify réservée au propriétaire ou à un administrateur.
          </p>
        ) : null}

        <section className="surface-card space-y-3 p-5 md:p-6">
          <h2 className="font-display text-xl">Connexions</h2>
          {!connections.length ? (
            <p className="text-sm text-muted">Aucune boutique connectée.</p>
          ) : (
            connections.map((c) => (
              <div
                key={c.id}
                className="flex flex-col gap-2 rounded-2xl border border-line bg-white/5 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="font-medium">{c.shopDomain}</p>
                  <p className="text-xs text-muted">Scopes : {c.scope || "—"}</p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="btn-secondary text-xs"
                    disabled={busy}
                    onClick={() => void loadProducts(c.id)}
                  >
                    Charger produits
                  </button>
                  {canManageConnection ? (
                    <button
                      type="button"
                      className="btn-secondary text-xs"
                      disabled={busy}
                      onClick={() => void disconnect(c.id)}
                    >
                      Déconnecter
                    </button>
                  ) : null}
                </div>
              </div>
            ))
          )}
        </section>

        {products.length ? (
          <section className="surface-card space-y-3 p-5 md:p-6">
            <h2 className="font-display text-xl">Produits</h2>
            <ul className="space-y-3">
              {products.map((p) => (
                <li key={p.id} className="rounded-2xl border border-line bg-white/5 p-4">
                  <p className="font-medium">{p.title}</p>
                  <p className="mt-1 text-xs text-muted">
                    {p.status}
                    {p.price ? ` · ${p.price}` : ""}
                  </p>
                  <p className="mt-2 line-clamp-3 text-sm text-muted">
                    {p.description || "Sans description"}
                  </p>
                  <button
                    type="button"
                    className="btn-secondary mt-3 text-xs"
                    disabled={busy}
                    onClick={() => void runPreview(p)}
                  >
                    Prévisualiser amélioration (sans IA payante)
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {preview && selected ? (
          <section className="surface-card space-y-4 p-5 md:p-6">
            <h2 className="font-display text-xl">Avant / après</h2>
            <p className="text-xs text-muted">
              {preview.paidAiUsed ? "IA payante utilisée" : "Heuristique locale — pas d'appel payant"}{" "}
              · champs : {preview.changes.join(", ") || "aucun"}
            </p>
            <div className="grid gap-3 md:grid-cols-2">
              <div className="rounded-2xl border border-line bg-white/5 p-3">
                <p className="text-xs font-semibold uppercase text-muted">Avant</p>
                <p className="mt-2 font-medium">{preview.before.title}</p>
                <p className="mt-2 text-sm text-muted">{preview.before.description}</p>
              </div>
              <div className="rounded-2xl border border-accent/40 bg-accent-soft/20 p-3">
                <p className="text-xs font-semibold uppercase text-muted">Après (proposition)</p>
                <p className="mt-2 font-medium">{preview.after.title}</p>
                <p className="mt-2 text-sm text-muted">{preview.after.description}</p>
              </div>
            </div>
            <button
              type="button"
              className="btn-primary text-sm disabled:opacity-60"
              disabled={busy}
              onClick={() => void requestPublish()}
            >
              Demander publication (validation humaine)
            </button>
          </section>
        ) : null}

        <p className="text-sm">
          <Link href="/dashboard" className="font-semibold text-accent">
            ← Tableau de bord
          </Link>
        </p>
      </div>
  );

  return (
    <AppShell>
      <PlanGate
        plan={account?.plan}
        required="business"
        toolSlug="shopify"
        isAdmin={account?.isAdmin}
        runtimeReady={runtimeReady}
        preview={workspace}
      >
        {workspace}
      </PlanGate>
    </AppShell>
  );
}
