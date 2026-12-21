"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { AppShell } from "@/components/app-shell";
import { ToolIcon } from "@/components/tool-icon";
import {
  duplicateCreation,
  fetchAccount,
  fetchCreations,
  removeCreation,
  type Account,
  type Creation,
} from "@/lib/account";
import { getTool, listedTools, planAllows } from "@/lib/catalog";
import { FAVORITES_CHANGED_EVENT, readFavoriteIds, toggleFavoriteId } from "@/lib/creations/favorites";

const EMPTY_FAVORITES: string[] = [];

function subscribeFavoriteIds(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener(FAVORITES_CHANGED_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener(FAVORITES_CHANGED_EVENT, onStoreChange);
  };
}

function serverFavoriteIds() {
  return EMPTY_FAVORITES;
}

type FilterMode = "all" | "favorites" | "text" | "image" | "demo";

export default function CreationsPage() {
  const [creations, setCreations] = useState<Creation[]>([]);
  const [copied, setCopied] = useState("");
  const [query, setQuery] = useState("");
  const [toolFilter, setToolFilter] = useState("all");
  const [mode, setMode] = useState<FilterMode>("all");
  const favorites = useSyncExternalStore(subscribeFavoriteIds, readFavoriteIds, serverFavoriteIds);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [account, setAccount] = useState<Account | null>(null);
  const [loaded, setLoaded] = useState(false);

  async function reload() {
    const next = await fetchCreations().catch(() => []);
    setCreations(next);
    setLoaded(true);
  }

  useEffect(() => {
    let active = true;
    fetchCreations()
      .catch(() => [])
      .then((next) => {
        if (!active) return;
        setCreations(next);
        setLoaded(true);
      });
    fetchAccount().then((next) => {
      if (active) setAccount(next);
    });
    return () => {
      active = false;
    };
  }, []);

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const creation of creations) {
      counts.set(creation.tool, (counts.get(creation.tool) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([slug, count]) => ({
        slug,
        count,
        label: getTool(slug)?.menu ?? slug,
      }))
      .sort((a, b) => b.count - a.count);
  }, [creations]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return creations.filter((creation) => {
      const isImage = creation.kind === "image" || Boolean(creation.imageUrl);
      if (toolFilter !== "all" && creation.tool !== toolFilter) return false;
      if (mode === "favorites" && !favorites.includes(creation.id)) return false;
      if (mode === "text" && isImage) return false;
      if (mode === "image" && !isImage) return false;
      if (mode === "demo" && !creation.demo) return false;
      if (!q) return true;
      return (
        creation.title.toLowerCase().includes(q) ||
        creation.content.toLowerCase().includes(q) ||
        (getTool(creation.tool)?.menu ?? creation.tool).toLowerCase().includes(q)
      );
    });
  }, [creations, favorites, mode, query, toolFilter]);

  async function remove(id: string) {
    setBusyId(id);
    setError("");
    try {
      await removeCreation(id);
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Suppression impossible.");
    } finally {
      setBusyId("");
    }
  }

  async function duplicate(id: string) {
    setBusyId(id);
    setError("");
    try {
      await duplicateCreation(id);
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Duplication impossible.");
    } finally {
      setBusyId("");
    }
  }

  async function downloadImage(creation: Creation) {
    if (!creation.imageUrl) return;
    const response = await fetch(creation.imageUrl);
    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = `${creation.title.replace(/[^\w\-]+/g, "_").slice(0, 60) || "visuel"}.png`;
    anchor.click();
    URL.revokeObjectURL(objectUrl);
  }

  function toggleFavorite(id: string) {
    toggleFavoriteId(id);
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-5xl">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-turquoise">Bibliothèque</p>
        <h1 className="page-title mt-2 font-display tracking-tight">
          Mes <span className="gradient-text">créations</span>
        </h1>
        <p className="mt-3 text-sm leading-6 text-muted">
          Bibliothèque de vos visuels, affiches et textes d&apos;accompagnement. Les favoris sont enregistrés sur cet appareil.
        </p>

        <div className="mt-6 grid gap-3 sm:grid-cols-[1.4fr_auto]">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Rechercher un titre, un outil, un contenu…"
            className="field"
          />
          <select
            value={toolFilter}
            onChange={(event) => setToolFilter(event.target.value)}
            className="field sm:min-w-[220px]"
          >
            <option value="all">Toutes les catégories</option>
            {listedTools().map((tool) => (
              <option key={tool.slug} value={tool.slug}>
                {tool.menu}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {(
            [
              ["all", "Tout"],
              ["favorites", "Favoris"],
              ["text", "Texte"],
              ["image", "Visuels"],
              ["demo", "Démo"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setMode(value)}
              className={`chip ${
                mode === value
                  ? "border-transparent bg-gradient-to-r from-electric to-accent-deep text-white"
                  : ""
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {categories.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {categories.map((category) => (
              <button
                key={category.slug}
                type="button"
                onClick={() => setToolFilter(category.slug)}
                className={`chip ${toolFilter === category.slug ? "chip-active" : ""}`}
              >
                {category.label} · {category.count}
              </button>
            ))}
          </div>
        )}

        {error && (
          <p className="mt-4 rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">
            {error}
          </p>
        )}

        {!loaded ? (
          <div className="mt-8 rounded-[1.5rem] border border-dashed border-line bg-white/5 px-6 py-12 text-center">
            <p className="font-display text-2xl text-ink">Chargement de l&apos;historique…</p>
            <p className="mx-auto mt-3 max-w-md text-sm text-muted">
              Vos créations enregistrées apparaissent ici dès que le compte est lu.
            </p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="mt-8 rounded-[1.5rem] border border-dashed border-line bg-white/5 px-6 py-12 text-center">
            <p className="font-display text-2xl text-ink">
              {creations.length === 0 ? "Votre bibliothèque est vide" : "Aucun résultat"}
            </p>
            <p className="mx-auto mt-3 max-w-md text-sm text-muted">
              {creations.length === 0
                ? "Créez un visuel, une affiche ou un texte d'accompagnement : tout apparaîtra ici, du plus récent au plus ancien."
                : "Élargissez la recherche ou réinitialisez les filtres pour retrouver vos créations."}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Link href="/studio/social" className="btn-primary inline-flex">
                Ouvrir Social Studio
              </Link>
              {account && (account.isAdmin || planAllows(account.plan, "premium")) ? (
                <Link href="/studio/design" className="btn-secondary inline-flex">
                  Design Studio
                </Link>
              ) : (
                <Link href="/tarifs" className="btn-secondary inline-flex">
                  Visuels dès Premium
                </Link>
              )}
              {creations.length > 0 && (
                <button
                  type="button"
                  className="btn-secondary inline-flex"
                  onClick={() => {
                    setQuery("");
                    setToolFilter("all");
                    setMode("all");
                  }}
                >
                  Réinitialiser les filtres
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="mt-8 space-y-4">
            <p className="text-xs text-muted">
              {filtered.length} résultat{filtered.length > 1 ? "s" : ""} · historique du plus récent au plus ancien
            </p>
            {filtered.map((creation) => {
              const isImage = creation.kind === "image" || Boolean(creation.imageUrl);
              const fav = favorites.includes(creation.id);
              return (
                <article key={creation.id} className="surface-card rise p-4 sm:p-6">
                  <div className="flex flex-col gap-4">
                    <div className="flex gap-3">
                      <ToolIcon slug={creation.tool} size="sm" />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-violet">
                            {getTool(creation.tool)?.menu ?? creation.tool}
                            {isImage ? " · Visuel" : ""}
                          </p>
                          {creation.demo ? (
                            <span className="rounded-full border border-warm/40 bg-warm/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-warm">
                              Démo · 0 crédit
                            </span>
                          ) : (
                            <span className="rounded-full border border-turquoise/35 bg-turquoise/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-turquoise">
                              Réel
                            </span>
                          )}
                        </div>
                        <h2 className="mt-1 break-words font-display text-xl sm:text-2xl">
                          {creation.title}
                        </h2>
                        <p className="mt-1 text-xs text-muted">
                          {new Date(creation.createdAt).toLocaleString("fr-FR", {
                            dateStyle: "medium",
                            timeStyle: "short",
                          })}
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                      <button
                        type="button"
                        onClick={() => toggleFavorite(creation.id)}
                        className={`chip ${fav ? "border-warm/40 text-warm" : ""}`}
                      >
                        {fav ? "★ Favori" : "☆ Favori"}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === creation.id}
                        onClick={() => duplicate(creation.id)}
                        className="chip disabled:opacity-50"
                      >
                        Dupliquer
                      </button>
                      {isImage && creation.imageUrl ? (
                        <button
                          type="button"
                          onClick={() => downloadImage(creation)}
                          className="chip"
                        >
                          Télécharger
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={async () => {
                            await navigator.clipboard.writeText(creation.content);
                            setCopied(creation.id);
                          }}
                          className="chip"
                        >
                          {copied === creation.id ? "Copié" : "Copier"}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyId === creation.id}
                        onClick={() => remove(creation.id)}
                        className="chip border-rose-400/30 text-rose-200 disabled:opacity-50"
                      >
                        Supprimer
                      </button>
                    </div>
                  </div>
                  {isImage && creation.imageUrl ? (
                    <div className="mt-4 overflow-hidden rounded-2xl border border-line bg-black/20">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={creation.imageUrl}
                        alt={creation.title}
                        className="mx-auto max-h-96 w-auto object-contain"
                      />
                    </div>
                  ) : (
                    <p className="mt-4 whitespace-pre-line text-sm leading-7 text-ink/90">{creation.content}</p>
                  )}
                  <div className="mt-4">
                    <Link
                      href={`/outils/${creation.tool}`}
                      className="text-sm font-semibold text-electric hover:text-violet"
                    >
                      Rouvrir l&apos;outil →
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
