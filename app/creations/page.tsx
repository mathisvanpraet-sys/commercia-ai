"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { ToolIcon } from "@/components/tool-icon";
import { fetchCreations, removeCreation, type Creation } from "@/lib/account";
import { getTool } from "@/lib/catalog";

export default function CreationsPage() {
  const [creations, setCreations] = useState<Creation[]>([]);
  const [copied, setCopied] = useState("");

  useEffect(() => {
    fetchCreations().then(setCreations).catch(() => setCreations([]));
  }, []);

  async function remove(id: string) {
    await removeCreation(id);
    setCreations(await fetchCreations());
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

  return (
    <AppShell>
      <div className="mx-auto max-w-4xl">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-warm">Bibliothèque</p>
        <h1 className="mt-2 font-display text-4xl tracking-tight md:text-5xl">Vos créations</h1>
        <p className="mt-3 text-sm leading-6 text-muted">
          Textes et visuels restent enregistrés sur le serveur de ce projet, associés à votre compte.
        </p>

        {creations.length === 0 ? (
          <div className="mt-8 rounded-[1.5rem] border border-dashed border-line bg-white/60 px-6 py-12 text-center">
            <p className="text-sm text-muted">Aucune création pour le moment.</p>
            <Link href="/outils/instagram" className="btn-primary mt-5 inline-flex">
              Créer une publication
            </Link>
          </div>
        ) : (
          <div className="mt-8 space-y-4">
            {creations.map((creation) => {
              const isImage = creation.kind === "image" || Boolean(creation.imageUrl);
              return (
                <article key={creation.id} className="surface-card p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex gap-3">
                      <ToolIcon slug={creation.tool} size="sm" />
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-warm">
                          {getTool(creation.tool)?.menu ?? creation.tool}
                          {creation.demo ? " · Démonstration" : ""}
                          {isImage ? " · Visuel" : ""}
                        </p>
                        <h2 className="mt-1 font-display text-2xl">{creation.title}</h2>
                        <p className="mt-1 text-xs text-muted">
                          {new Date(creation.createdAt).toLocaleString("fr-FR", {
                            dateStyle: "medium",
                            timeStyle: "short",
                          })}
                        </p>
                      </div>
                    </div>
                    <div className="flex gap-3 text-sm">
                      {isImage && creation.imageUrl ? (
                        <button
                          type="button"
                          onClick={() => downloadImage(creation)}
                          className="font-semibold text-accent"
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
                          className="font-semibold text-accent"
                        >
                          {copied === creation.id ? "Copié" : "Copier"}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => remove(creation.id)}
                        className="text-muted transition hover:text-ink"
                      >
                        Supprimer
                      </button>
                    </div>
                  </div>
                  {isImage && creation.imageUrl ? (
                    <div className="mt-4 overflow-hidden rounded-2xl border border-line bg-sand/30">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={creation.imageUrl}
                        alt={creation.title}
                        className="mx-auto max-h-96 w-auto object-contain"
                      />
                    </div>
                  ) : (
                    <p className="mt-4 whitespace-pre-line text-sm leading-7 text-ink">{creation.content}</p>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
