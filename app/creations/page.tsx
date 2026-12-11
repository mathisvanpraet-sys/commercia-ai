"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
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

  return (
    <AppShell>
      <div className="mx-auto max-w-4xl">
        <p className="text-xs uppercase tracking-[0.18em] text-gold">Bibliothèque</p>
        <h1 className="mt-2 font-display text-4xl tracking-tight md:text-5xl">Vos créations</h1>
        <p className="mt-3 text-sm leading-6 text-muted">
          Les textes restent enregistrés sur le serveur de ce projet, associés à votre compte.
        </p>

        {creations.length === 0 ? (
          <p className="mt-8 rounded-3xl border border-dashed border-line px-6 py-10 text-sm text-muted">
            Aucune création pour le moment. Ouvrez un outil depuis le menu.
          </p>
        ) : (
          <div className="mt-8 space-y-4">
            {creations.map((creation) => (
              <article key={creation.id} className="rounded-3xl border border-line bg-card p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs uppercase tracking-[0.14em] text-gold">
                      {getTool(creation.tool)?.menu ?? creation.tool}
                      {creation.demo ? " · Démonstration" : ""}
                    </p>
                    <h2 className="mt-1 font-display text-2xl">{creation.title}</h2>
                    <p className="mt-1 text-xs text-muted">
                      {new Date(creation.createdAt).toLocaleString("fr-FR", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </p>
                  </div>
                  <div className="flex gap-4 text-sm">
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(creation.content);
                        setCopied(creation.id);
                      }}
                      className="text-pine"
                    >
                      {copied === creation.id ? "Copié" : "Copier"}
                    </button>
                    <button type="button" onClick={() => remove(creation.id)} className="text-muted hover:text-ink">
                      Supprimer
                    </button>
                  </div>
                </div>
                <p className="mt-4 whitespace-pre-line text-sm leading-7">{creation.content}</p>
              </article>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
