"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { fetchAccount, type Account } from "@/lib/account";
import { DESIGN_FORMATS, designFormatFromQuery, getDesignFormat } from "@/lib/design/formats";
import { canvasToPngBlob, renderDesignPoster } from "@/lib/design/render";
import {
  applyDesignTemplate,
  designDraftReady,
  designFilename,
  emptyDesignDraft,
  normalizeDesignDraft,
  type DesignDraft,
} from "@/lib/design/spec";
import { DESIGN_TEMPLATES } from "@/lib/design/templates";
import { downloadBlob } from "@/lib/media/image-overlay";

export function DesignWorkspace() {
  const searchParams = useSearchParams();
  const [account, setAccount] = useState<Account | null>(null);
  const [draft, setDraft] = useState<DesignDraft>(() => {
    if (searchParams.get("prefill") !== "1") return emptyDesignDraft();
    return normalizeDesignDraft({
      shopName: searchParams.get("commerce") || "",
      productName: searchParams.get("produit") || "",
      price: searchParams.get("prix") || "",
      slogan: searchParams.get("texte") || "",
      promo: searchParams.get("promo") || "",
      formatId: designFormatFromQuery(searchParams.get("format")),
    });
  });
  const [photoDataUrl, setPhotoDataUrl] = useState("");
  const [previewUrl, setPreviewUrl] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void fetchAccount().then((next) => {
      setAccount(next);
      setDraft((current) =>
        normalizeDesignDraft({
          ...current,
          shopName: current.shopName || next?.shopName || "",
        }),
      );
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    const handle = window.setTimeout(() => {
      void renderDesignPoster({ draft, photoDataUrl: photoDataUrl || null })
        .then((canvas) => canvasToPngBlob(canvas))
        .then((blob) => {
          if (cancelled) return;
          const url = URL.createObjectURL(blob);
          setPreviewUrl((prev) => {
            if (prev.startsWith("blob:")) URL.revokeObjectURL(prev);
            return url;
          });
          setError("");
        })
        .catch((cause) => {
          if (!cancelled) setError(cause instanceof Error ? cause.message : "Aperçu impossible.");
        });
    }, 80);
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [draft, photoDataUrl]);

  const format = useMemo(() => getDesignFormat(draft.formatId), [draft.formatId]);

  function patch(next: Partial<DesignDraft>) {
    setDraft((current) => normalizeDesignDraft({ ...current, ...next }));
  }

  function onPhoto(file: File | null) {
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setError("Photo : PNG, JPEG ou WebP uniquement.");
      return;
    }
    if (file.size > 4_000_000) {
      setError("Photo trop volumineuse (max 4 Mo).");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setPhotoDataUrl(String(reader.result));
    reader.readAsDataURL(file);
  }

  async function download() {
    if (!designDraftReady(draft)) {
      setError("Indiquez le nom du commerce et le produit avant l'export.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const canvas = await renderDesignPoster({ draft, photoDataUrl: photoDataUrl || null });
      const blob = await canvasToPngBlob(canvas);
      downloadBlob(blob, designFilename(draft));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Export impossible.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="surface-card p-5 md:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-turquoise">AI Design Studio</p>
        <h1 className="page-title mt-1 font-display">Créer un visuel commercial</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-muted">
          Modèles, formats réseaux et affiches, couleurs, nom du commerce, produit et prix. L&apos;aperçu
          est composé localement dans le navigateur. Aucune image IA n&apos;est générée ici.
        </p>
        {account?.previewSimulation ? (
          <p className="mt-3 text-sm text-warm">
            Preview : composition locale uniquement. Aucun appel IA, aucun crédit débité.
          </p>
        ) : (
          <p className="mt-3 text-sm text-muted">
            L&apos;outil Visuels IA reste disponible pour un fond généré, séparément de cette composition.
          </p>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
        <section className="surface-card space-y-5 p-5 md:p-6">
          <div>
            <p className="text-sm font-medium">Modèle</p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {DESIGN_TEMPLATES.map((template) => (
                <button
                  key={template.id}
                  type="button"
                  onClick={() => setDraft((current) => applyDesignTemplate(current, template.id))}
                  className={`rounded-2xl border px-4 py-3 text-left text-sm ${
                    draft.templateId === template.id ? "border-accent bg-accent-soft" : "border-line bg-white/5"
                  }`}
                >
                  <span className="font-semibold">{template.title}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-sm font-medium">Format</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {DESIGN_FORMATS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => patch({ formatId: item.id })}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                    draft.formatId === item.id ? "bg-accent text-white" : "bg-white/5 text-muted"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-muted">
              {format.hint} · {format.width}×{format.height}px
            </p>
          </div>

          <label className="block text-sm font-medium">
            Nom du commerce
            <input
              className="field mt-2"
              value={draft.shopName}
              onChange={(event) => patch({ shopName: event.target.value })}
            />
          </label>
          <label className="block text-sm font-medium">
            Produit
            <input
              className="field mt-2"
              value={draft.productName}
              onChange={(event) => patch({ productName: event.target.value })}
            />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-medium">
              Prix
              <input
                className="field mt-2"
                value={draft.price}
                onChange={(event) => patch({ price: event.target.value })}
              />
            </label>
            <label className="block text-sm font-medium">
              Badge promo
              <input
                className="field mt-2"
                value={draft.promo}
                onChange={(event) => patch({ promo: event.target.value })}
              />
            </label>
          </div>
          <label className="block text-sm font-medium">
            Accroche
            <input
              className="field mt-2"
              value={draft.slogan}
              onChange={(event) => patch({ slogan: event.target.value })}
            />
          </label>
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block text-sm font-medium">
              Couleur principale
              <input
                type="color"
                className="mt-2 h-11 w-full cursor-pointer rounded-xl border border-line bg-transparent"
                value={draft.primaryColor}
                onChange={(event) => patch({ primaryColor: event.target.value })}
              />
            </label>
            <label className="block text-sm font-medium">
              Couleur d&apos;accent
              <input
                type="color"
                className="mt-2 h-11 w-full cursor-pointer rounded-xl border border-line bg-transparent"
                value={draft.secondaryColor}
                onChange={(event) => patch({ secondaryColor: event.target.value })}
              />
            </label>
            <label className="block text-sm font-medium">
              Couleur du texte
              <input
                type="color"
                className="mt-2 h-11 w-full cursor-pointer rounded-xl border border-line bg-transparent"
                value={draft.textColor}
                onChange={(event) => patch({ textColor: event.target.value })}
              />
            </label>
          </div>
          <label className="block text-sm font-medium">
            Photo produit (facultatif)
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="mt-2 block w-full text-sm text-muted file:mr-3 file:rounded-full file:border-0 file:bg-accent file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white"
              onChange={(event) => onPhoto(event.target.files?.[0] ?? null)}
            />
          </label>
          {error ? (
            <p className="text-sm text-warm" role="alert">
              {error}
            </p>
          ) : null}
          <div className="flex flex-col gap-3 sm:flex-row">
            <button type="button" onClick={() => void download()} className="btn-primary" disabled={busy}>
              {busy ? "Export…" : "Télécharger le PNG"}
            </button>
            <Link href="/outils/visuels" className="btn-secondary">
              Ouvrir Visuels IA
            </Link>
          </div>
        </section>

        <section className="surface-card p-5 md:p-6">
          <h2 className="font-display text-2xl">Aperçu réel</h2>
          <p className="mt-2 text-sm text-muted">Le fichier téléchargé reprend exactement cet aperçu.</p>
          <div className="mt-4 overflow-hidden rounded-2xl border border-line bg-black/20">
            {previewUrl ? (
              // Preview is a local blob URL generated in the browser.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={previewUrl} alt="Aperçu du visuel" className="h-auto w-full" />
            ) : (
              <p className="p-6 text-sm text-muted">Préparation de l&apos;aperçu…</p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
