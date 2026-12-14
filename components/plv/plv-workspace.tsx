"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { fetchAccount, fetchCreations, type Account, type Creation } from "@/lib/account";
import { isToolOperational } from "@/lib/billing/plan-access";
import { minPlanLabel, planAllows, planName } from "@/lib/catalog";
import { PlanGate } from "@/components/plan-gate";
import { ToolIcon } from "@/components/tool-icon";
import { formatsForSupport, resolvePlvFormat, PLV_FORMAT_OPTIONS } from "@/lib/plv/formats";
import { buildDefaultPlvLayout } from "@/lib/plv/layout";
import {
  canvasToBlob,
  blobToDataUrl,
  downloadBlob,
  exportPlvPdf,
  renderPlvPoster,
} from "@/lib/plv/render-poster";
import { PLV_COLOR_PRESETS, PLV_PROMO_SUGGESTIONS, slogansForSupport } from "@/lib/plv/suggestions";
import { PLV_TEMPLATES, templateToFields } from "@/lib/plv/templates";
import {
  PLV_STYLES,
  PLV_SUPPORTS,
  type PlvFields,
  type PlvLayout,
  type PlvStyle,
  type PlvSupport,
} from "@/lib/plv/types";

type Step = 1 | 2 | 3 | 4 | 5;

const STEPS: { id: Step; label: string }[] = [
  { id: 1, label: "Support" },
  { id: 2, label: "Infos" },
  { id: 3, label: "Style" },
  { id: 4, label: "Générer" },
  { id: 5, label: "Éditer" },
];

function emptyFields(storeName = ""): PlvFields {
  return {
    support: "Affiche promotionnelle",
    format: "A3 portrait",
    productName: "",
    description: "",
    priceOriginal: "",
    pricePromo: "",
    discountPercent: "",
    dateStart: "",
    dateEnd: "",
    storeName,
    adCopy: "",
    companyName: storeName,
    primaryColor: "#0f172a",
    secondaryColor: "#38bdf8",
    style: "Moderne",
    mood: "Contemporain et net",
  };
}

function safeFilename(value: string) {
  return value.replace(/[^\w\-]+/g, "_").slice(0, 60) || "affiche-plv";
}

export function PlvWorkspace() {
  const [step, setStep] = useState<Step>(1);
  const [fields, setFields] = useState<PlvFields>(() => emptyFields());
  const [layout, setLayout] = useState<PlvLayout>(() => buildDefaultPlvLayout(emptyFields()));
  const [templateId, setTemplateId] = useState<string | undefined>();
  const [backgroundUrl, setBackgroundUrl] = useState("");
  const [backgroundPath, setBackgroundPath] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [showGuides, setShowGuides] = useState(false);
  const [account, setAccount] = useState<Account | null>(null);
  const [history, setHistory] = useState<Creation[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [savedId, setSavedId] = useState<string | null>(null);
  const [logoName, setLogoName] = useState("");

  const format = resolvePlvFormat(fields.format) ?? resolvePlvFormat("A3 portrait")!;
  const formatOptions = useMemo(() => {
    const preferred = formatsForSupport(fields.support);
    return preferred.length ? preferred : PLV_FORMAT_OPTIONS;
  }, [fields.support]);

  useEffect(() => {
    let active = true;
    Promise.all([fetchAccount(), fetchCreations("plv").catch(() => [])]).then(([nextAccount, creations]) => {
      if (!active) return;
      setAccount(nextAccount);
      setHistory(creations);
      if (nextAccount?.shopName) {
        setFields((current) => ({
          ...current,
          storeName: current.storeName || nextAccount.shopName,
          companyName: current.companyName || nextAccount.shopName,
        }));
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!formatOptions.includes(fields.format)) {
      setFields((current) => ({ ...current, format: formatOptions[0] ?? "A3 portrait" }));
    }
  }, [fields.format, formatOptions]);

  async function refreshPreview(nextLayout = layout, bg = backgroundUrl, guides = showGuides) {
    try {
      const canvas = await renderPlvPoster({
        format,
        layout: nextLayout,
        backgroundUrl: bg || null,
        showGuides: guides,
      });
      const blob = await canvasToBlob(canvas, "image/png");
      const url = URL.createObjectURL(blob);
      setPreviewUrl((prev) => {
        if (prev.startsWith("blob:")) URL.revokeObjectURL(prev);
        return url;
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Aperçu impossible.");
    }
  }

  useEffect(() => {
    if (step >= 4) {
      void refreshPreview();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, layout, backgroundUrl, fields.format, showGuides]);

  function patchFields(patch: Partial<PlvFields>) {
    setFields((current) => {
      const next = { ...current, ...patch };
      if (step < 5) {
        setLayout(buildDefaultPlvLayout(next));
      }
      return next;
    });
  }

  function applyTemplate(id: string) {
    const template = PLV_TEMPLATES.find((item) => item.id === id);
    if (!template) return;
    const next = {
      ...emptyFields(fields.storeName),
      ...templateToFields(template, fields.storeName || fields.companyName),
    } as PlvFields;
    setTemplateId(id);
    setFields(next);
    setLayout(buildDefaultPlvLayout(next));
    setStep(2);
  }

  function applyStyleColors(style: PlvStyle) {
    const preset = PLV_COLOR_PRESETS[style];
    patchFields({
      style,
      primaryColor: preset.primary,
      secondaryColor: preset.secondary,
      mood: preset.mood,
    });
    setLayout((current) => ({
      ...current,
      primaryColor: preset.primary,
      secondaryColor: preset.secondary,
      accentColor: preset.accent,
    }));
  }

  async function generateBackground() {
    setLoading(true);
    setError("");
    setSavedId(null);
    try {
      const response = await fetch("/api/media/plv", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "background", fields }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Génération du fond impossible.");
      const url = typeof data.backgroundUrl === "string" ? data.backgroundUrl : "";
      if (!url) throw new Error("Aucun fond n'a été renvoyé.");
      setBackgroundUrl(url);
      setBackgroundPath(typeof data.backgroundPath === "string" ? data.backgroundPath : null);
      if (data.layout && typeof data.layout === "object") {
        setLayout((current) => ({
          ...current,
          ...data.layout,
          logoDataUrl: current.logoDataUrl,
        }));
      }
      setStep(5);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Une erreur est survenue.");
    } finally {
      setLoading(false);
    }
  }

  async function regenerateBackground() {
    await generateBackground();
  }

  async function composeCanvas() {
    return renderPlvPoster({
      format,
      layout,
      backgroundUrl: backgroundUrl || null,
      showGuides: false,
    });
  }

  async function saveCreation() {
    setSaving(true);
    setError("");
    try {
      const canvas = await composeCanvas();
      const blob = await canvasToBlob(canvas, "image/jpeg", 0.92);
      if (blob.size > 5_000_000) {
        throw new Error("Fichier trop volumineux pour le stockage (max 5 Mo). Réduisez le format.");
      }
      const imageDataUrl = await blobToDataUrl(blob);
      const response = await fetch("/api/media/plv", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save",
          fields,
          layout,
          imageDataUrl,
          backgroundPath,
          templateId,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Enregistrement impossible.");
      setSavedId(typeof data.id === "string" ? data.id : "ok");
      if (account && data.quotas?.images) {
        setAccount({
          ...account,
          quotas: {
            text: account.quotas?.text ?? {
              used: account.used,
              limit: account.limit,
              remaining: account.remaining,
            },
            images: {
              used: Number(data.quotas.images.used ?? 0),
              limit: Number(data.quotas.images.limit ?? 0),
              remaining: Number(data.quotas.images.remaining ?? 0),
            },
            videos: account.quotas?.videos ?? { used: 0, limit: 0, remaining: 0 },
          },
        });
      }
      setHistory(await fetchCreations("plv").catch(() => []));
      if (typeof data.imageUrl === "string" && data.imageUrl) {
        setPreviewUrl(data.imageUrl);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Enregistrement impossible.");
    } finally {
      setSaving(false);
    }
  }

  async function exportPng() {
    const canvas = await composeCanvas();
    const blob = await canvasToBlob(canvas, "image/png");
    await downloadBlob(blob, `${safeFilename(layout.title)}.png`);
  }

  async function exportJpeg() {
    const canvas = await composeCanvas();
    const blob = await canvasToBlob(canvas, "image/jpeg", 0.92);
    await downloadBlob(blob, `${safeFilename(layout.title)}.jpg`);
  }

  async function exportPdf() {
    try {
      const canvas = await composeCanvas();
      await exportPlvPdf({
        canvas,
        format,
        filename: `${safeFilename(layout.title)}.pdf`,
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Export PDF impossible.");
    }
  }

  function restart() {
    const next = emptyFields(account?.shopName ?? "");
    setFields(next);
    setLayout(buildDefaultPlvLayout(next));
    setTemplateId(undefined);
    setBackgroundUrl("");
    setBackgroundPath(null);
    setPreviewUrl("");
    setSavedId(null);
    setLogoName("");
    setError("");
    setShowGuides(false);
    setStep(1);
  }

  function onLogoFile(file: File | null) {
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setError("Logo : PNG, JPEG ou WebP uniquement.");
      return;
    }
    if (file.size > 1_500_000) {
      setError("Logo trop volumineux (max 1,5 Mo).");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      setLogoName(file.name);
      setLayout((current) => ({ ...current, logoDataUrl: dataUrl }));
    };
    reader.readAsDataURL(file);
  }

  const lockedByPlan =
    Boolean(account) && !account!.isAdmin && !planAllows(account!.plan, "premium");
  const lockedByOps = Boolean(account) && !account!.isAdmin && !isToolOperational("plv");
  const formLocked = lockedByPlan || lockedByOps;

  const aspectPadding = `${(format.exportHeight / format.exportWidth) * 100}%`;

  const wizard = (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {STEPS.map((item) => {
          const active = step === item.id;
          const done = step > item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id <= 4 || backgroundUrl) setStep(item.id);
              }}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold tracking-wide transition ${
                active
                  ? "bg-accent text-white"
                  : done
                    ? "bg-accent-soft text-accent"
                    : "bg-white/5 text-muted"
              }`}
            >
              {item.id}. {item.label}
            </button>
          );
        })}
      </div>

      {step === 1 && (
        <div className="space-y-5">
          <div>
            <p className="text-sm font-medium">Type de support</p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {PLV_SUPPORTS.map((support) => (
                <button
                  key={support}
                  type="button"
                  onClick={() => patchFields({ support: support as PlvSupport })}
                  className={`rounded-2xl border px-4 py-3 text-left text-sm transition ${
                    fields.support === support
                      ? "border-accent bg-accent-soft text-ink"
                      : "border-line bg-white/5 text-muted hover:border-accent/40"
                  }`}
                >
                  {support}
                </button>
              ))}
            </div>
          </div>

          <label className="block text-sm font-medium">
            Format
            <select
              value={fields.format}
              onChange={(event) => patchFields({ format: event.target.value })}
              className="field mt-2 text-sm"
            >
              {formatOptions.map((option) => (
                <option key={option}>{option}</option>
              ))}
            </select>
          </label>

          <div>
            <p className="text-sm font-medium">Modèles prêts à personnaliser</p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {PLV_TEMPLATES.map((template) => (
                <button
                  key={template.id}
                  type="button"
                  onClick={() => applyTemplate(template.id)}
                  className="rounded-2xl border border-line bg-white/5 px-4 py-3 text-left transition hover:border-accent/50"
                >
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-turquoise">
                    {template.category}
                    {template.season ? ` · ${template.season}` : ""}
                  </p>
                  <p className="mt-1 font-medium text-ink">{template.title}</p>
                  <p className="mt-1 text-xs text-muted">
                    {template.support} · {template.format}
                  </p>
                </button>
              ))}
            </div>
          </div>

          <button type="button" onClick={() => setStep(2)} className="btn-primary w-full sm:w-auto">
            Continuer
          </button>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <label className="block text-sm font-medium">
            Nom du produit
            <input
              value={fields.productName}
              onChange={(event) => patchFields({ productName: event.target.value })}
              className="field mt-2 text-sm"
              placeholder="Ex. Pain spécial aux noix"
            />
          </label>
          <label className="block text-sm font-medium">
            Description
            <textarea
              value={fields.description}
              onChange={(event) => patchFields({ description: event.target.value })}
              className="field mt-2 text-sm"
              rows={3}
              placeholder="Détails utiles pour le client"
            />
          </label>
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block text-sm font-medium">
              Prix initial
              <input
                value={fields.priceOriginal}
                onChange={(event) => patchFields({ priceOriginal: event.target.value })}
                className="field mt-2 text-sm"
                placeholder="29,90 €"
              />
            </label>
            <label className="block text-sm font-medium">
              Prix promo
              <input
                value={fields.pricePromo}
                onChange={(event) => patchFields({ pricePromo: event.target.value })}
                className="field mt-2 text-sm"
                placeholder="19,90 €"
              />
            </label>
            <label className="block text-sm font-medium">
              Réduction %
              <input
                value={fields.discountPercent}
                onChange={(event) => patchFields({ discountPercent: event.target.value })}
                className="field mt-2 text-sm"
                placeholder="30"
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            {PLV_PROMO_SUGGESTIONS.map((promo) => (
              <button
                key={promo}
                type="button"
                className="rounded-full border border-line px-3 py-1 text-xs text-muted hover:border-accent/50 hover:text-ink"
                onClick={() => {
                  if (promo.startsWith("-")) {
                    patchFields({ discountPercent: promo.replace(/[^\d]/g, "") });
                  } else {
                    patchFields({ adCopy: promo });
                  }
                }}
              >
                {promo}
              </button>
            ))}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-medium">
              Date de début
              <input
                value={fields.dateStart}
                onChange={(event) => patchFields({ dateStart: event.target.value })}
                className="field mt-2 text-sm"
                placeholder="12/03"
              />
            </label>
            <label className="block text-sm font-medium">
              Date de fin
              <input
                value={fields.dateEnd}
                onChange={(event) => patchFields({ dateEnd: event.target.value })}
                className="field mt-2 text-sm"
                placeholder="24/03"
              />
            </label>
          </div>
          <label className="block text-sm font-medium">
            Nom du magasin
            <input
              value={fields.storeName}
              onChange={(event) => patchFields({ storeName: event.target.value, companyName: event.target.value })}
              className="field mt-2 text-sm"
              placeholder="Maison Albane"
            />
          </label>
          <label className="block text-sm font-medium">
            Texte publicitaire
            <textarea
              value={fields.adCopy}
              onChange={(event) => patchFields({ adCopy: event.target.value })}
              className="field mt-2 text-sm"
              rows={3}
              placeholder="Offre limitée en magasin"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            {slogansForSupport(fields.support).map((slogan) => (
              <button
                key={slogan}
                type="button"
                className="rounded-full border border-line px-3 py-1 text-xs text-muted hover:border-accent/50 hover:text-ink"
                onClick={() => patchFields({ adCopy: slogan })}
              >
                {slogan}
              </button>
            ))}
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <button type="button" onClick={() => setStep(1)} className="btn-secondary">
              Retour
            </button>
            <button
              type="button"
              onClick={() => setStep(3)}
              disabled={!fields.productName && !fields.adCopy}
              className="btn-primary flex-1 disabled:opacity-60"
            >
              Continuer
            </button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4">
          <label className="block text-sm font-medium">
            Nom de l&apos;entreprise
            <input
              value={fields.companyName}
              onChange={(event) => patchFields({ companyName: event.target.value })}
              className="field mt-2 text-sm"
            />
          </label>
          <div>
            <p className="text-sm font-medium">Style graphique</p>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {PLV_STYLES.map((style) => (
                <button
                  key={style}
                  type="button"
                  onClick={() => applyStyleColors(style)}
                  className={`rounded-2xl border px-3 py-2 text-sm ${
                    fields.style === style
                      ? "border-accent bg-accent-soft"
                      : "border-line bg-white/5 text-muted"
                  }`}
                >
                  {style}
                </button>
              ))}
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-medium">
              Couleur principale
              <input
                type="color"
                value={fields.primaryColor}
                onChange={(event) => patchFields({ primaryColor: event.target.value })}
                className="mt-2 h-11 w-full cursor-pointer rounded-xl border border-line bg-transparent"
              />
            </label>
            <label className="block text-sm font-medium">
              Couleur secondaire
              <input
                type="color"
                value={fields.secondaryColor}
                onChange={(event) => patchFields({ secondaryColor: event.target.value })}
                className="mt-2 h-11 w-full cursor-pointer rounded-xl border border-line bg-transparent"
              />
            </label>
          </div>
          <label className="block text-sm font-medium">
            Ambiance souhaitée
            <input
              value={fields.mood}
              onChange={(event) => patchFields({ mood: event.target.value })}
              className="field mt-2 text-sm"
              placeholder="Chaleureux, premium, festif…"
            />
          </label>
          <label className="block text-sm font-medium">
            Logo personnel (facultatif)
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="mt-2 block w-full text-sm text-muted file:mr-3 file:rounded-full file:border-0 file:bg-accent file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white"
              onChange={(event) => onLogoFile(event.target.files?.[0] ?? null)}
            />
            {logoName ? <p className="mt-2 text-xs text-turquoise">Logo : {logoName}</p> : null}
          </label>
          <div className="flex flex-col gap-3 sm:flex-row">
            <button type="button" onClick={() => setStep(2)} className="btn-secondary">
              Retour
            </button>
            <button type="button" onClick={() => setStep(4)} className="btn-primary flex-1">
              Continuer
            </button>
          </div>
        </div>
      )}

      {step === 4 && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-line bg-white/5 px-4 py-4 text-sm leading-6 text-muted">
            <p>
              Support <span className="text-ink">{fields.support}</span> · format{" "}
              <span className="text-ink">{fields.format}</span>
            </p>
            <p className="mt-2">
              Produit <span className="text-ink">{fields.productName || "—"}</span>
              {fields.pricePromo ? (
                <>
                  {" "}
                  · prix <span className="text-ink">{fields.pricePromo}</span>
                </>
              ) : null}
            </p>
            <p className="mt-2">
              L&apos;IA génère uniquement le fond (sans texte). Les prix, dates et slogans saisis restent
              exacts grâce à la composition déterministe.
            </p>
            <p className="mt-2">
              1 crédit image sera débité uniquement à l&apos;enregistrement de l&apos;affiche finale.
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <button type="button" onClick={() => setStep(3)} className="btn-secondary">
              Retour
            </button>
            <button
              type="button"
              onClick={generateBackground}
              disabled={loading || formLocked || !account}
              className="btn-primary flex-1 disabled:opacity-60"
            >
              {loading
                ? "Génération du fond…"
                : lockedByOps
                  ? "Bientôt disponible"
                  : lockedByPlan
                    ? `Réservé ${minPlanLabel("premium")}`
                    : "Générer l'affiche"}
            </button>
          </div>
        </div>
      )}

      {step === 5 && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm font-medium">
              Titre
              <input
                value={layout.title}
                onChange={(event) => setLayout({ ...layout, title: event.target.value })}
                className="field mt-2 text-sm"
              />
            </label>
            <label className="block text-sm font-medium">
              Badge
              <input
                value={layout.badge}
                onChange={(event) => setLayout({ ...layout, badge: event.target.value })}
                className="field mt-2 text-sm"
              />
            </label>
          </div>
          <label className="block text-sm font-medium">
            Sous-titre
            <textarea
              value={layout.subtitle}
              onChange={(event) => setLayout({ ...layout, subtitle: event.target.value })}
              className="field mt-2 text-sm"
              rows={2}
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm font-medium">
              Prix initial
              <input
                value={layout.priceOriginal}
                onChange={(event) => setLayout({ ...layout, priceOriginal: event.target.value })}
                className="field mt-2 text-sm"
              />
            </label>
            <label className="block text-sm font-medium">
              Prix promo
              <input
                value={layout.pricePromo}
                onChange={(event) => setLayout({ ...layout, pricePromo: event.target.value })}
                className="field mt-2 text-sm"
              />
            </label>
          </div>
          <label className="block text-sm font-medium">
            Pied de page / dates
            <input
              value={layout.footer}
              onChange={(event) => setLayout({ ...layout, footer: event.target.value })}
              className="field mt-2 text-sm"
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm font-medium">
              Couleur principale
              <input
                type="color"
                value={layout.primaryColor}
                onChange={(event) => setLayout({ ...layout, primaryColor: event.target.value })}
                className="mt-2 h-11 w-full cursor-pointer rounded-xl border border-line bg-transparent"
              />
            </label>
            <label className="block text-sm font-medium">
              Couleur secondaire
              <input
                type="color"
                value={layout.secondaryColor}
                onChange={(event) => setLayout({ ...layout, secondaryColor: event.target.value })}
                className="mt-2 h-11 w-full cursor-pointer rounded-xl border border-line bg-transparent"
              />
            </label>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm font-medium">
              Taille titre ({layout.titleSize})
              <input
                type="range"
                min={40}
                max={140}
                value={layout.titleSize}
                onChange={(event) => setLayout({ ...layout, titleSize: Number(event.target.value) })}
                className="mt-3 w-full"
              />
            </label>
            <label className="block text-sm font-medium">
              Taille prix ({layout.priceSize})
              <input
                type="range"
                min={40}
                max={160}
                value={layout.priceSize}
                onChange={(event) => setLayout({ ...layout, priceSize: Number(event.target.value) })}
                className="mt-3 w-full"
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            {(["left", "center", "right"] as const).map((align) => (
              <button
                key={align}
                type="button"
                onClick={() => setLayout({ ...layout, contentAlign: align })}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                  layout.contentAlign === align ? "bg-accent text-white" : "bg-white/5 text-muted"
                }`}
              >
                Alignement {align === "left" ? "gauche" : align === "right" ? "droite" : "centre"}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setLayout({ ...layout, showBadge: !layout.showBadge })}
              className="rounded-full bg-white/5 px-3 py-1.5 text-xs font-semibold text-muted"
            >
              {layout.showBadge ? "Masquer badge" : "Afficher badge"}
            </button>
            <button
              type="button"
              onClick={() => setLayout({ ...layout, showPricePanel: !layout.showPricePanel })}
              className="rounded-full bg-white/5 px-3 py-1.5 text-xs font-semibold text-muted"
            >
              {layout.showPricePanel ? "Masquer prix" : "Afficher prix"}
            </button>
            <button
              type="button"
              onClick={() => setShowGuides((value) => !value)}
              className="rounded-full bg-white/5 px-3 py-1.5 text-xs font-semibold text-muted"
            >
              {showGuides ? "Masquer guides impression" : "Aperçu impression"}
            </button>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <button
              type="button"
              onClick={regenerateBackground}
              disabled={loading}
              className="btn-secondary disabled:opacity-60"
            >
              {loading ? "Régénération…" : "Régénérer le fond"}
            </button>
            <button type="button" onClick={exportPng} className="btn-secondary">
              PNG
            </button>
            <button type="button" onClick={exportJpeg} className="btn-secondary">
              JPEG
            </button>
            <button type="button" onClick={exportPdf} className="btn-secondary">
              PDF impression
            </button>
            <button
              type="button"
              onClick={saveCreation}
              disabled={saving || !backgroundUrl}
              className="btn-primary flex-1 disabled:opacity-60"
            >
              {saving ? "Enregistrement…" : savedId ? "Enregistré ✓" : "Enregistrer dans Mes créations"}
            </button>
            <button type="button" onClick={restart} className="btn-secondary">
              Recommencer
            </button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
      <section className="rise surface-card p-6 md:p-8">
        <div className="flex items-start gap-4">
          <ToolIcon slug="plv" />
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-turquoise">Outil</p>
            <h1 className="mt-1 font-display text-4xl tracking-tight">Affiches &amp; PLV IA</h1>
          </div>
        </div>
        <p className="mt-4 text-sm leading-6 text-muted">
          Créez une affiche professionnelle en 5 étapes : support, infos commerciales, style, fond IA, puis
          édition et export impression.
        </p>
        <p className="mt-4 rounded-2xl bg-accent-soft px-4 py-3 text-sm text-accent-deep">
          {account
            ? account.isAdmin
              ? `Mode test administrateur · images ${account.quotas?.images.used ?? 0} / ${account.quotas?.images.limit ?? 0}`
              : `Offre ${planName(account.plan)} · images ${account.quotas?.images.used ?? 0} / ${account.quotas?.images.limit ?? 0}`
            : "Connectez-vous pour générer une affiche."}
        </p>

        {formLocked ? (
          <div className="mt-6">
            <PlanGate
              plan={account?.plan}
              required="premium"
              toolSlug="plv"
              isAdmin={account?.isAdmin}
              preview={wizard}
            >
              {wizard}
            </PlanGate>
          </div>
        ) : (
          <div className="mt-6">{wizard}</div>
        )}

        {error ? (
          <div className="mt-4 rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-4 text-sm leading-6 text-rose-100">
            <p>{error}</p>
            {(error.includes("inclus à partir") || error.includes("pas encore opérationnel")) && (
              <Link href="/tarifs" className="mt-3 inline-block font-semibold text-accent">
                Voir les abonnements
              </Link>
            )}
          </div>
        ) : null}
      </section>

      <section className="rise surface-card p-6 md:p-8" style={{ animationDelay: "80ms" }}>
        <h2 className="font-display text-2xl">Aperçu</h2>
        <p className="mt-2 text-sm text-muted">
          {format.label} · {format.exportWidth}×{format.exportHeight}px
          {format.category === "print"
            ? ` · ${format.widthMm}×${format.heightMm} mm · fond perdu ${format.bleedMm} mm`
            : null}
        </p>
        <div className="mt-5 overflow-hidden rounded-2xl border border-line bg-[#050814]">
          <div className="relative w-full" style={{ paddingBottom: aspectPadding }}>
            {previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={previewUrl}
                alt={layout.title || "Aperçu affiche"}
                className="absolute inset-0 h-full w-full object-contain"
              />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center px-6 text-center text-sm text-muted">
                L&apos;aperçu respectera les proportions du format choisi après la génération.
              </div>
            )}
          </div>
        </div>
      </section>

      {history.length > 0 ? (
        <section className="surface-card p-6 lg:col-span-2">
          <h2 className="font-display text-2xl">Dernières affiches</h2>
          <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {history.slice(0, 4).map((creation) => (
              <article key={creation.id} className="rounded-2xl border border-line bg-white/5 px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-warm">Affiche</p>
                <p className="mt-1 font-medium">{creation.title}</p>
                {creation.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={creation.imageUrl}
                    alt={creation.title}
                    className="mt-3 max-h-40 w-full rounded-xl object-cover"
                  />
                ) : null}
              </article>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
