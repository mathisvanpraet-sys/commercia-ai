"use client";

import Link from "next/link";
import { FormEvent, useMemo, useState } from "react";
import {
  EMPTY_CAMPAIGN_BRIEF,
  buildStoryboard,
  campaignBriefReady,
  normalizeCampaignBrief,
  type CampaignBrief,
} from "@/lib/campaign-brief";

export function VideoStoryboard({ shopName }: { shopName?: string }) {
  const [brief, setBrief] = useState<CampaignBrief>({
    ...EMPTY_CAMPAIGN_BRIEF,
    commerce: shopName ?? "",
  });
  const [ready, setReady] = useState(false);
  const [appliedShopName, setAppliedShopName] = useState(shopName ?? "");
  const scenes = useMemo(() => (ready ? buildStoryboard(brief) : []), [brief, ready]);

  if ((shopName ?? "") !== appliedShopName) {
    setAppliedShopName(shopName ?? "");
    if (shopName) {
      setBrief((current) => ({ ...current, commerce: current.commerce || shopName }));
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBrief((current) => normalizeCampaignBrief(current));
    setReady(true);
  }

  function download() {
    const text = scenes
      .map(
        (scene) =>
          `Scène ${scene.index} — ${scene.title} (${scene.duration})\nVisuel : ${scene.visual}\nTexte à l'écran : ${scene.onScreen}`,
      )
      .join("\n\n");
    const blob = new Blob(
      [
        `Storyboard Commercia AI — ce n'est pas une vidéo générée.\n\n${text}\n`,
      ],
      { type: "text/plain;charset=utf-8" },
    );
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "storyboard-commercia.txt";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <section className="surface-card p-5 md:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-turquoise">Pro / Business</p>
        <h1 className="page-title mt-1 font-display">AI Video Studio</h1>
        <p className="mt-3 text-sm leading-6 text-muted">
          Préparez un concept, un storyboard et un scénario visuel. Aucune vidéo n&apos;est générée,
          aucun crédit vidéo n&apos;est débité, aucun rendu fictif n&apos;est affiché.
        </p>
        <form onSubmit={onSubmit} className="mt-6 grid gap-4 md:grid-cols-2">
          {(
            [
              ["commerce", "Commerce"],
              ["produit", "Produit"],
              ["objectif", "Objectif"],
              ["publicCible", "Public cible"],
              ["periode", "Période"],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="block text-sm font-medium">
              {label}
              <input
                className="field mt-2"
                value={brief[key]}
                onChange={(event) => setBrief((current) => ({ ...current, [key]: event.target.value }))}
                required={key === "commerce" || key === "produit" || key === "objectif"}
              />
            </label>
          ))}
          <div className="md:col-span-2">
            <button type="submit" className="btn-primary">
              Préparer le storyboard
            </button>
          </div>
        </form>
      </section>

      {ready && (
        <section className="surface-card p-5 md:p-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-2xl">Storyboard 15 secondes</h2>
              <p className="mt-1 text-sm text-muted">
                Structure locale à partir de votre brief. Ce n&apos;est pas une vidéo.
              </p>
            </div>
            <button
              type="button"
              className="btn-secondary"
              onClick={download}
              disabled={!campaignBriefReady(normalizeCampaignBrief(brief))}
            >
              Télécharger le storyboard
            </button>
          </div>
          <ol className="mt-6 grid gap-4 md:grid-cols-2">
            {scenes.map((scene) => (
              <li key={scene.index} className="rounded-2xl border border-line bg-white/5 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-electric">
                  Scène {scene.index} · {scene.duration}
                </p>
                <h3 className="mt-2 font-semibold">{scene.title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted">{scene.visual}</p>
                <p className="mt-2 text-sm text-ink">Texte à l&apos;écran : {scene.onScreen}</p>
              </li>
            ))}
          </ol>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Link href="/outils/tiktok" className="btn-secondary">
              Idées TikTok texte
            </Link>
            <Link href="/outils/videos" className="btn-secondary">
              Génération vidéo indisponible
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}
