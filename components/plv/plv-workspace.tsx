"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { fetchAccount, fetchCreations, type Account, type Creation } from "@/lib/account";
import { isToolOperational } from "@/lib/billing/plan-access";
import { minPlanLabel, planAllows, planName } from "@/lib/catalog";
import { PlanGate } from "@/components/plan-gate";
import { imageCreditConsumedNotice } from "@/lib/preview-copy";
import { ToolIcon } from "@/components/tool-icon";
import { readActiveEstablishment } from "@/lib/org/establishment-context";
import { orgFetch, readConfirmedOrganizationId } from "@/lib/org/org-api";
import { PLV_COMPOSITIONS, PLV_FONTS, type PlvCompositionId } from "@/lib/plv/compositions";
import { frenchToIsoDate, isoToFrenchDate, validatePromotionDates } from "@/lib/plv/dates";
import { formatsForSupport, resolvePlvFormat, PLV_FORMAT_OPTIONS } from "@/lib/plv/formats";
import { applyComposition, buildDefaultPlvLayout } from "@/lib/plv/layout";
import {
  computeDiscount,
  resolvePricePresentation,
  type DiscountRoundMode,
  type PriceDisplayMode,
} from "@/lib/plv/pricing";
import {
  canvasToBlob,
  blobToDataUrl,
  downloadBlob,
  estimateExportDpi,
  exportPlvPdf,
  renderPlvPoster,
} from "@/lib/plv/render-poster";
import { PLV_COLOR_PRESETS, PLV_PROMO_SUGGESTIONS, slogansForSupport } from "@/lib/plv/suggestions";
import { PLV_TEMPLATES, templateToFields, templatesByCategory } from "@/lib/plv/templates";
import {
  PLV_COPY_TONES,
  PLV_STYLES,
  PLV_SUPPORTS,
  type PlvCopyTone,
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
    priceDisplayMode: "percent",
    discountRoundMode: "integer",
    customBadge: "",
    copyTone: "Commercial",
  };
}

function safeFilename(value: string) {
  return value.replace(/[^\w\-]+/g, "_").slice(0, 60) || "affiche-plv";
}

function syncLayoutFromFields(fields: PlvFields, previous?: PlvLayout): PlvLayout {
  const next = buildDefaultPlvLayout(fields);
  if (!previous) return next;
  return {
    ...next,
    composition: previous.composition,
    fontId: previous.fontId,
    titleOffsetY: previous.titleOffsetY,
    priceOffsetY: previous.priceOffsetY,
    badgeOffsetY: previous.badgeOffsetY,
    contentGap: previous.contentGap,
    showFrame: previous.showFrame,
    frameColor: previous.frameColor,
    showShapeAccent: previous.showShapeAccent,
    logoDataUrl: previous.logoDataUrl,
    titleSize: previous.titleSize,
    priceSize: previous.priceSize,
    contentAlign: previous.contentAlign,
    panelOpacity: previous.panelOpacity,
  };
}

export function PlvWorkspace() {
  const searchParams = useSearchParams();
  const [step, setStep] = useState<Step>(1);
  const [fields, setFields] = useState<PlvFields>(() => emptyFields());
  const [layout, setLayout] = useState<PlvLayout>(() => buildDefaultPlvLayout(emptyFields()));
  const [historyStack, setHistoryStack] = useState<PlvLayout[]>([]);
  const [futureStack, setFutureStack] = useState<PlvLayout[]>([]);
  const [templateId, setTemplateId] = useState<string | undefined>();
  const [templateCategory, setTemplateCategory] = useState("Promotions");
  const [backgroundUrl, setBackgroundUrl] = useState("");
  const [backgroundPath, setBackgroundPath] = useState<string | null>(null);
  const [localComposed, setLocalComposed] = useState(false);
  const [previewUrl, setPreviewUrl] = useState("");
  const [beforeUrl, setBeforeUrl] = useState("");
  const [showGuides, setShowGuides] = useState(false);
  const [showGrid, setShowGrid] = useState(false);
  const [showBeforeAfter, setShowBeforeAfter] = useState(false);
  const [exportPreviewUrl, setExportPreviewUrl] = useState("");
  const [account, setAccount] = useState<Account | null>(null);
  const [accountLoaded, setAccountLoaded] = useState(false);
  const [history, setHistory] = useState<Creation[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [assistLoading, setAssistLoading] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [savedId, setSavedId] = useState<string | null>(null);
  const [logoName, setLogoName] = useState("");
  const [assistantBrief, setAssistantBrief] = useState("");
  const [improveSuggestions, setImproveSuggestions] = useState<{
    improved: string;
    slogans: string[];
    notes: string;
  } | null>(null);
  const [proposeSuggestion, setProposeSuggestion] = useState<Record<string, string> | null>(null);

  const prefillKey = searchParams.get("prefill") === "1" ? searchParams.toString() : "";
  const [appliedPrefillKey, setAppliedPrefillKey] = useState("");
  if (prefillKey && prefillKey !== appliedPrefillKey) {
    const patch: Partial<PlvFields> = {};
    for (const key of [
      "productName",
      "description",
      "adCopy",
      "storeName",
      "support",
      "format",
      "style",
      "priceOriginal",
      "pricePromo",
    ] as const) {
      const value = searchParams.get(key);
      if (value) (patch as Record<string, string>)[key] = value.slice(0, 400);
    }
    setAppliedPrefillKey(prefillKey);
    if (Object.keys(patch).length > 0) {
      const next = { ...fields, ...patch } as PlvFields;
      setFields(next);
      setLayout(buildDefaultPlvLayout(next));
      setStep(2);
    }
  }

  const format = resolvePlvFormat(fields.format) ?? resolvePlvFormat("A3 portrait")!;
  const exportDpi = estimateExportDpi(format);
  const formatOptions = useMemo(() => {
    const preferred = formatsForSupport(fields.support);
    return preferred.length ? preferred : PLV_FORMAT_OPTIONS;
  }, [fields.support]);

  const dateValidation = useMemo(
    () => validatePromotionDates({ dateStart: fields.dateStart, dateEnd: fields.dateEnd }),
    [fields.dateStart, fields.dateEnd],
  );

  const discount = useMemo(
    () =>
      computeDiscount({
        priceOriginal: fields.priceOriginal,
        pricePromo: fields.pricePromo,
        roundMode: fields.discountRoundMode,
      }),
    [fields.priceOriginal, fields.pricePromo, fields.discountRoundMode],
  );

  const categories = useMemo(() => templatesByCategory(), []);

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
    }).finally(() => {
      if (active) setAccountLoaded(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const fallbackFormat = formatOptions[0] ?? "A3 portrait";
  if (!formatOptions.includes(fields.format)) {
    setFields((current) =>
      formatOptions.includes(current.format) ? current : { ...current, format: fallbackFormat },
    );
  }

  const layoutRef = useRef(layout);
  const dragSnapshotRef = useRef<PlvLayout | null>(null);

  useEffect(() => {
    layoutRef.current = layout;
  }, [layout]);

  function pushHistory(next: PlvLayout) {
    setHistoryStack((stack) => [...stack.slice(-29), layoutRef.current]);
    setFutureStack([]);
    setLayout(next);
  }

  /** Live slider/color tweaks without flooding undo history. */
  function beginContinuousEdit() {
    if (!dragSnapshotRef.current) dragSnapshotRef.current = layoutRef.current;
  }

  function patchLayoutLive(partial: Partial<PlvLayout>) {
    beginContinuousEdit();
    setLayout((current) => ({ ...current, ...partial }));
  }

  function endContinuousEdit() {
    const snapshot = dragSnapshotRef.current;
    if (!snapshot) return;
    dragSnapshotRef.current = null;
    if (snapshot === layoutRef.current) return;
    setHistoryStack((stack) => [...stack.slice(-29), snapshot]);
    setFutureStack([]);
  }

  function undo() {
    setHistoryStack((stack) => {
      if (!stack.length) return stack;
      const previous = stack[stack.length - 1]!;
      setFutureStack((future) => [layoutRef.current, ...future].slice(0, 30));
      setLayout(previous);
      return stack.slice(0, -1);
    });
  }

  function redo() {
    setFutureStack((stack) => {
      if (!stack.length) return stack;
      const next = stack[0]!;
      setHistoryStack((past) => [...past, layoutRef.current].slice(-30));
      setLayout(next);
      return stack.slice(1);
    });
  }

  useEffect(() => {
    if (step !== 5) return;
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
        return;
      }
      const mod = event.metaKey || event.ctrlKey;
      if (!mod) return;
      if (event.key === "z" && !event.shiftKey) {
        event.preventDefault();
        undo();
      } else if (event.key === "y" || (event.key === "z" && event.shiftKey)) {
        event.preventDefault();
        redo();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step, historyStack.length, futureStack.length]);

  async function refreshPreview(nextLayout = layout, bg = backgroundUrl) {
    try {
      const canvas = await renderPlvPoster({
        format,
        layout: nextLayout,
        backgroundUrl: bg || null,
        showGuides,
        showGrid,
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
    if (step < 4) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void refreshPreview();
    });
    return () => {
      cancelled = true;
    };
    // refreshPreview closes over the latest render values listed below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, layout, backgroundUrl, fields.format, showGuides, showGrid]);

  function patchFields(patch: Partial<PlvFields>, options?: { rebuildLayout?: boolean }) {
    setFields((current) => {
      let next = { ...current, ...patch };

      if ("priceOriginal" in patch || "pricePromo" in patch || "discountRoundMode" in patch || "priceDisplayMode" in patch || "customBadge" in patch) {
        const presentation = resolvePricePresentation({
          priceOriginal: next.priceOriginal,
          pricePromo: next.pricePromo,
          displayMode: next.priceDisplayMode,
          customBadge: next.customBadge,
          roundMode: next.discountRoundMode,
        });
        const computed = computeDiscount({
          priceOriginal: next.priceOriginal,
          pricePromo: next.pricePromo,
          roundMode: next.discountRoundMode,
        });
        next = {
          ...next,
          discountPercent: computed.ok ? String(Math.round(computed.percent * 10) / 10) : "",
        };
        if (options?.rebuildLayout !== false && step < 5) {
          setLayout((prev) => {
            const rebuilt = syncLayoutFromFields(next, prev);
            return {
              ...rebuilt,
              badge: presentation.badge || rebuilt.badge,
              showBadge: presentation.showBadge || Boolean(next.customBadge),
              showPricePanel: presentation.showPricePanel,
              showOriginalPrice: presentation.showOriginal,
            };
          });
        } else if (step >= 5) {
          setLayout((prev) => ({
            ...prev,
            priceOriginal: next.priceOriginal,
            pricePromo: next.pricePromo,
            badge:
              next.priceDisplayMode === "custom-badge"
                ? next.customBadge || prev.badge
                : presentation.badge || prev.badge,
            showBadge: presentation.showBadge || next.priceDisplayMode === "custom-badge",
            showPricePanel: presentation.showPricePanel,
            showOriginalPrice: presentation.showOriginal,
          }));
        }
      }

      if ("dateStart" in patch || "dateEnd" in patch || "adCopy" in patch || "productName" in patch || "description" in patch) {
        const dates = validatePromotionDates({ dateStart: next.dateStart, dateEnd: next.dateEnd });
        if (step < 5) {
          setLayout((prev) => syncLayoutFromFields(next, prev));
        } else {
          setLayout((prev) => ({
            ...prev,
            title: next.productName || prev.title,
            subtitle: next.description || prev.subtitle,
            footer: [dates.phrase, next.adCopy].filter(Boolean).join(" · ").slice(0, 180),
          }));
        }
      }

      if (
        "style" in patch ||
        "primaryColor" in patch ||
        "secondaryColor" in patch ||
        "mood" in patch ||
        "storeName" in patch ||
        "companyName" in patch
      ) {
        if (step < 5) setLayout((prev) => syncLayoutFromFields(next, prev));
      }

      return next;
    });
  }

  function applyTemplate(id: string) {
    const template = PLV_TEMPLATES.find((item) => item.id === id);
    if (!template) return;
    const mapped = templateToFields(template, fields.storeName || fields.companyName);
    const next: PlvFields = {
      ...emptyFields(fields.storeName),
      ...mapped,
      priceDisplayMode: "percent",
      discountRoundMode: "integer",
      customBadge: "",
      copyTone: "Commercial",
    };
    const computed = computeDiscount({
      priceOriginal: next.priceOriginal,
      pricePromo: next.pricePromo,
      roundMode: next.discountRoundMode,
    });
    if (computed.ok) next.discountPercent = String(Math.round(computed.percent * 10) / 10);
    setTemplateId(id);
    setFields(next);
    setLayout(buildDefaultPlvLayout(next));
    setHistoryStack([]);
    setFutureStack([]);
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
    pushHistory({
      ...layout,
      primaryColor: preset.primary,
      secondaryColor: preset.secondary,
      accentColor: preset.accent,
    });
  }

  async function generateBackground() {
    if (!dateValidation.ok) {
      setError(dateValidation.error || "Dates invalides.");
      return;
    }
    if (!discount.ok && discount.reason === "promo-higher") {
      setError(discount.message);
      return;
    }
    setLoading(true);
    setError("");
    setInfo("");
    setSavedId(null);
    try {
      const establishmentId = readActiveEstablishment(readConfirmedOrganizationId())?.id ?? null;
      const response = await orgFetch("/api/media/plv", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "background",
          fields,
          ...(establishmentId ? { establishmentId } : {}),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Génération du fond impossible.");
      const url = typeof data.backgroundUrl === "string" ? data.backgroundUrl : "";
      if (!url) throw new Error("Aucun fond n'a été renvoyé.");
      setBeforeUrl(url);
      setBackgroundUrl(url);
      setBackgroundPath(typeof data.backgroundPath === "string" ? data.backgroundPath : null);
      if (data.layout && typeof data.layout === "object") {
        setLayout((current) => ({
          ...current,
          ...data.layout,
          logoDataUrl: current.logoDataUrl,
          composition: current.composition,
          fontId: current.fontId,
        }));
      }
      setInfo(
        account?.previewSimulation
          ? "Fond de simulation Preview généré. Aucun crédit image n'est débité."
          : "Fond généré. Aucun crédit image débité tant que vous n'enregistrez pas l'affiche.",
      );
      setLocalComposed(false);
      setStep(5);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Une erreur est survenue.");
    } finally {
      setLoading(false);
    }
  }

  function composeWithoutAi() {
    if (!dateValidation.ok) {
      setError(dateValidation.error || "Dates invalides.");
      return;
    }
    if (!discount.ok && discount.reason === "promo-higher") {
      setError(discount.message);
      return;
    }
    if (!fields.productName.trim() && !fields.adCopy.trim()) {
      setError("Indiquez au minimum le produit ou le texte de l'affiche.");
      return;
    }
    setError("");
    setBackgroundUrl("");
    setBackgroundPath(null);
    setLocalComposed(true);
    setLayout(buildDefaultPlvLayout(fields));
    setHistoryStack([]);
    setFutureStack([]);
    setInfo(
      "Composition locale sans IA. Prix, dates et textes restent exacts. Téléchargez PNG, JPEG ou PDF. Aucun crédit image n'est débité.",
    );
    setStep(5);
  }

  async function regenerateBackground() {
    const confirmed = window.confirm(
      account?.previewSimulation
        ? "Régénérer le fond de simulation Preview. Aucun appel IA réel et aucun crédit image. Continuer ?"
        : "Régénérer le fond appelle OpenAI Images (coût fournisseur). Aucun crédit image Commercia n'est débité tant que vous n'enregistrez pas. Continuer ?",
    );
    if (!confirmed) return;
    await generateBackground();
  }

  async function composeCanvas(withGuides = false) {
    return renderPlvPoster({
      format,
      layout,
      backgroundUrl: backgroundUrl || null,
      showGuides: withGuides,
      showGrid: false,
    });
  }

  async function saveCreation() {
    setSaving(true);
    setError("");
    try {
      const canvas = await composeCanvas(false);
      const blob = await canvasToBlob(canvas, "image/jpeg", 0.92);
      if (blob.size > 5_000_000) {
        throw new Error("Fichier trop volumineux pour le stockage (max 5 Mo). Réduisez le format.");
      }
      const imageDataUrl = await blobToDataUrl(blob);
      const establishmentId = readActiveEstablishment(readConfirmedOrganizationId())?.id ?? null;
      const response = await orgFetch("/api/media/plv", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save",
          fields,
          layout,
          imageDataUrl,
          backgroundPath,
          templateId,
          ...(establishmentId ? { establishmentId } : {}),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Enregistrement impossible.");
      const persisted = data.persisted === true || (typeof data.id === "string" && data.id.length > 0);
      setSavedId(typeof data.id === "string" ? data.id : "");
      setInfo(
        persisted
          ? imageCreditConsumedNotice(account, "Affiche enregistrée · 1 crédit image consommé.", true)
          : imageCreditConsumedNotice(account, "Affiche générée, enregistrement bibliothèque incomplet.", false),
      );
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
      if (typeof data.imageUrl === "string" && data.imageUrl) setPreviewUrl(data.imageUrl);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Enregistrement impossible.");
    } finally {
      setSaving(false);
    }
  }

  async function prepareExportPreview() {
    const canvas = await composeCanvas(false);
    const blob = await canvasToBlob(canvas, "image/jpeg", 0.92);
    const url = URL.createObjectURL(blob);
    setExportPreviewUrl((prev) => {
      if (prev.startsWith("blob:")) URL.revokeObjectURL(prev);
      return url;
    });
  }

  async function exportPng() {
    await prepareExportPreview();
    const canvas = await composeCanvas(false);
    const blob = await canvasToBlob(canvas, "image/png");
    await downloadBlob(blob, `${safeFilename(layout.title)}.png`);
  }

  async function exportJpeg() {
    await prepareExportPreview();
    const canvas = await composeCanvas(false);
    const blob = await canvasToBlob(canvas, "image/jpeg", 0.92);
    await downloadBlob(blob, `${safeFilename(layout.title)}.jpg`);
  }

  async function exportPdf() {
    try {
      await prepareExportPreview();
      const canvas = await composeCanvas(false);
      await exportPlvPdf({
        canvas,
        format,
        filename: `${safeFilename(layout.title)}.pdf`,
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Export PDF impossible.");
    }
  }

  async function improveText() {
    setAssistLoading(true);
    setError("");
    setImproveSuggestions(null);
    try {
      const response = await orgFetch("/api/media/plv/assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "improve",
          text: fields.adCopy || fields.description || fields.productName,
          tone: fields.copyTone,
          fields,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Amélioration impossible.");
      setImproveSuggestions({
        improved: String(data.improved ?? ""),
        slogans: Array.isArray(data.slogans) ? data.slogans.map(String) : [],
        notes: String(data.notes ?? ""),
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Amélioration impossible.");
    } finally {
      setAssistLoading(false);
    }
  }

  async function proposePoster() {
    setAssistLoading(true);
    setError("");
    setProposeSuggestion(null);
    try {
      const response = await orgFetch("/api/media/plv/assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "propose",
          brief: assistantBrief || `${fields.productName} ${fields.adCopy}`.trim(),
          fields,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Proposition impossible.");
      setProposeSuggestion(data.suggestion ?? null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Proposition impossible.");
    } finally {
      setAssistLoading(false);
    }
  }

  function applyProposeSuggestion() {
    if (!proposeSuggestion) return;
    const style = (PLV_STYLES as readonly string[]).includes(proposeSuggestion.style)
      ? (proposeSuggestion.style as PlvStyle)
      : fields.style;
    const patch: Partial<PlvFields> = {
      productName: proposeSuggestion.title || fields.productName,
      adCopy: proposeSuggestion.adCopy || proposeSuggestion.slogan || fields.adCopy,
      description: proposeSuggestion.description || fields.description,
      style,
      primaryColor: /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(proposeSuggestion.primaryColor)
        ? proposeSuggestion.primaryColor
        : fields.primaryColor,
      secondaryColor: /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(proposeSuggestion.secondaryColor)
        ? proposeSuggestion.secondaryColor
        : fields.secondaryColor,
      mood: proposeSuggestion.mood || fields.mood,
    };
    patchFields(patch);
    const composition = proposeSuggestion.composition as PlvCompositionId;
    if (PLV_COMPOSITIONS.some((item) => item.id === composition)) {
      setLayout((prev) => applyComposition(syncLayoutFromFields({ ...fields, ...patch } as PlvFields, prev), composition));
    }
    setProposeSuggestion(null);
    setInfo("Proposition appliquée. Vérifiez prix et dates avant de générer.");
    setStep(3);
  }

  function restart() {
    const next = emptyFields(account?.shopName ?? "");
    setFields(next);
    setLayout(buildDefaultPlvLayout(next));
    setHistoryStack([]);
    setFutureStack([]);
    setTemplateId(undefined);
    setBackgroundUrl("");
    setBackgroundPath(null);
    setLocalComposed(false);
    setPreviewUrl("");
    setBeforeUrl("");
    setSavedId(null);
    setLogoName("");
    setError("");
    setInfo("");
    setShowGuides(false);
    setShowGrid(false);
    setImproveSuggestions(null);
    setProposeSuggestion(null);
    setAssistantBrief("");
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
      pushHistory({ ...layout, logoDataUrl: dataUrl });
    };
    reader.readAsDataURL(file);
  }

  const lockedByPlan =
    Boolean(account) && !account!.isAdmin && !planAllows(account!.plan, "premium");
  const lockedByOps = Boolean(account) && !account!.isAdmin && !isToolOperational("plv");
  const formLocked = lockedByPlan || lockedByOps;
  const aspectPadding = `${(format.exportHeight / format.exportWidth) * 100}%`;
  const categoryTemplates = categories.find(([name]) => name === templateCategory)?.[1] ?? PLV_TEMPLATES;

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
                if (item.id <= 4 || backgroundUrl || localComposed) setStep(item.id);
              }}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold tracking-wide transition ${
                active ? "bg-accent text-white" : done ? "bg-accent-soft text-accent" : "bg-white/5 text-muted"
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
            <p className="text-sm font-medium">Bibliothèque de modèles</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {categories.map(([name]) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => setTemplateCategory(name)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                    templateCategory === name ? "bg-accent text-white" : "bg-white/5 text-muted"
                  }`}
                >
                  {name}
                </button>
              ))}
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {categoryTemplates.map((template) => (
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

          <div className="rounded-2xl border border-line bg-white/5 p-4">
            <p className="text-sm font-medium">Assistant de création</p>
            <textarea
              value={assistantBrief}
              onChange={(event) => setAssistantBrief(event.target.value)}
              className="field mt-2 text-sm"
              rows={3}
              placeholder="Ex. Promotion chaussures à 79,90 € au lieu de 99,90 €"
            />
            <button
              type="button"
              onClick={proposePoster}
              disabled={assistLoading || !assistantBrief.trim() || formLocked}
              className="btn-secondary mt-3 disabled:opacity-60"
            >
              {assistLoading ? "Analyse…" : "Me proposer une affiche complète"}
            </button>
            {proposeSuggestion ? (
              <div className="mt-3 space-y-2 rounded-xl border border-accent/30 bg-accent-soft/40 p-3 text-sm">
                <p>
                  <span className="font-semibold">Titre :</span> {proposeSuggestion.title}
                </p>
                <p>
                  <span className="font-semibold">Slogan :</span> {proposeSuggestion.slogan}
                </p>
                <p>
                  <span className="font-semibold">Accroche :</span> {proposeSuggestion.hook}
                </p>
                <div className="flex gap-2">
                  <button type="button" className="btn-primary" onClick={applyProposeSuggestion}>
                    Appliquer
                  </button>
                  <button type="button" className="btn-secondary" onClick={() => setProposeSuggestion(null)}>
                    Ignorer
                  </button>
                </div>
              </div>
            ) : null}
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
              placeholder="Ex. Chaussures ville"
            />
          </label>
          <label className="block text-sm font-medium">
            Description
            <textarea
              value={fields.description}
              onChange={(event) => patchFields({ description: event.target.value })}
              className="field mt-2 text-sm"
              rows={3}
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-medium">
              Prix initial
              <input
                value={fields.priceOriginal}
                onChange={(event) => patchFields({ priceOriginal: event.target.value })}
                className="field mt-2 text-sm"
                placeholder="99,90 €"
              />
            </label>
            <label className="block text-sm font-medium">
              Prix promotionnel
              <input
                value={fields.pricePromo}
                onChange={(event) => patchFields({ pricePromo: event.target.value })}
                className="field mt-2 text-sm"
                placeholder="79,90 €"
              />
            </label>
          </div>

          <div className="rounded-2xl border border-line bg-white/5 px-4 py-3 text-sm">
            {discount.ok ? (
              <p className="text-turquoise">
                Réduction calculée automatiquement : <strong>{discount.roundedLabel}</strong>
              </p>
            ) : (
              <p className="text-muted">{discount.message}</p>
            )}
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-semibold uppercase tracking-wide text-muted">
                Affichage
                <select
                  value={fields.priceDisplayMode}
                  onChange={(event) =>
                    patchFields({ priceDisplayMode: event.target.value as PriceDisplayMode })
                  }
                  className="field mt-2 text-sm normal-case tracking-normal"
                >
                  <option value="percent">Pourcentage</option>
                  <option value="strikethrough">Prix barré + promo</option>
                  <option value="promo-only">Nouveau prix uniquement</option>
                  <option value="custom-badge">Texte promo personnalisé</option>
                </select>
              </label>
              <label className="block text-xs font-semibold uppercase tracking-wide text-muted">
                Arrondi %
                <select
                  value={fields.discountRoundMode}
                  onChange={(event) =>
                    patchFields({ discountRoundMode: event.target.value as DiscountRoundMode })
                  }
                  className="field mt-2 text-sm normal-case tracking-normal"
                >
                  <option value="integer">Entier (−21 %)</option>
                  <option value="one-decimal">1 décimale (−21,4 %)</option>
                </select>
              </label>
            </div>
            {fields.priceDisplayMode === "custom-badge" ? (
              <label className="mt-3 block text-sm font-medium">
                Texte promotionnel
                <input
                  value={fields.customBadge}
                  onChange={(event) => patchFields({ customBadge: event.target.value })}
                  className="field mt-2 text-sm"
                  placeholder="Prix choc"
                />
              </label>
            ) : null}
          </div>

          <div className="flex flex-wrap gap-2">
            {PLV_PROMO_SUGGESTIONS.map((promo) => (
              <button
                key={promo}
                type="button"
                className="rounded-full border border-line px-3 py-1 text-xs text-muted hover:border-accent/50 hover:text-ink"
                onClick={() => patchFields({ customBadge: promo, priceDisplayMode: "custom-badge" })}
              >
                {promo}
              </button>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-medium">
              Date de début
              <input
                type="date"
                value={frenchToIsoDate(fields.dateStart)}
                onChange={(event) => patchFields({ dateStart: isoToFrenchDate(event.target.value) })}
                className="field mt-2 text-sm"
              />
              <span className="mt-1 block text-xs text-muted">
                Affiché : {fields.dateStart || "—"} (JJ/MM/AAAA)
              </span>
            </label>
            <label className="block text-sm font-medium">
              Date de fin
              <input
                type="date"
                value={frenchToIsoDate(fields.dateEnd)}
                onChange={(event) => patchFields({ dateEnd: isoToFrenchDate(event.target.value) })}
                className="field mt-2 text-sm"
              />
              <span className="mt-1 block text-xs text-muted">
                Affiché : {fields.dateEnd || "—"} (JJ/MM/AAAA)
              </span>
            </label>
          </div>
          {dateValidation.error ? <p className="text-sm text-rose-300">{dateValidation.error}</p> : null}
          {dateValidation.warning ? <p className="text-sm text-orange">{dateValidation.warning}</p> : null}
          {dateValidation.phrase ? (
            <p className="rounded-xl bg-accent-soft px-3 py-2 text-sm text-accent-deep">{dateValidation.phrase}</p>
          ) : null}

          <label className="block text-sm font-medium">
            Nom du magasin
            <input
              value={fields.storeName}
              onChange={(event) =>
                patchFields({ storeName: event.target.value, companyName: event.target.value })
              }
              className="field mt-2 text-sm"
            />
          </label>
          <label className="block text-sm font-medium">
            Texte publicitaire
            <textarea
              value={fields.adCopy}
              onChange={(event) => patchFields({ adCopy: event.target.value })}
              className="field mt-2 text-sm"
              rows={3}
            />
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <label className="text-xs font-semibold uppercase tracking-wide text-muted">
              Ton
              <select
                value={fields.copyTone}
                onChange={(event) => patchFields({ copyTone: event.target.value as PlvCopyTone })}
                className="field mt-1 text-sm normal-case tracking-normal"
              >
                {PLV_COPY_TONES.map((tone) => (
                  <option key={tone}>{tone}</option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={improveText}
              disabled={assistLoading || !(fields.adCopy || fields.description)}
              className="btn-secondary disabled:opacity-60"
            >
              {assistLoading ? "Amélioration…" : "Améliorer mon texte avec l'IA"}
            </button>
          </div>

          {improveSuggestions ? (
            <div className="space-y-2 rounded-2xl border border-accent/30 bg-accent-soft/30 p-4 text-sm">
              <p className="font-medium">Proposition :</p>
              <p>{improveSuggestions.improved}</p>
              {improveSuggestions.slogans.length ? (
                <div className="flex flex-wrap gap-2">
                  {improveSuggestions.slogans.map((slogan) => (
                    <button
                      key={slogan}
                      type="button"
                      className="rounded-full border border-line px-3 py-1 text-xs"
                      onClick={() => patchFields({ adCopy: slogan })}
                    >
                      {slogan}
                    </button>
                  ))}
                </div>
              ) : null}
              <div className="flex gap-2">
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => {
                    patchFields({ adCopy: improveSuggestions.improved });
                    setImproveSuggestions(null);
                  }}
                >
                  Appliquer
                </button>
                <button type="button" className="btn-secondary" onClick={() => setImproveSuggestions(null)}>
                  Garder mon texte
                </button>
              </div>
              {improveSuggestions.notes ? (
                <p className="text-xs text-muted">{improveSuggestions.notes}</p>
              ) : null}
            </div>
          ) : null}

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
              disabled={(!fields.productName && !fields.adCopy) || !dateValidation.ok}
              className="btn-primary flex-1 disabled:opacity-60"
            >
              Continuer
            </button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4">
          <div>
            <p className="text-sm font-medium">Style graphique</p>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {PLV_STYLES.map((style) => (
                <button
                  key={style}
                  type="button"
                  onClick={() => applyStyleColors(style)}
                  className={`rounded-2xl border px-3 py-2 text-sm ${
                    fields.style === style ? "border-accent bg-accent-soft" : "border-line bg-white/5 text-muted"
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
            Ambiance
            <input
              value={fields.mood}
              onChange={(event) => patchFields({ mood: event.target.value })}
              className="field mt-2 text-sm"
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
              <span className="text-ink">{fields.support}</span> · {fields.format}
            </p>
            <p className="mt-2">
              {fields.productName || "—"}
              {discount.ok ? ` · ${discount.roundedLabel}` : null}
              {fields.pricePromo ? ` · ${fields.pricePromo}` : null}
            </p>
            {dateValidation.phrase ? <p className="mt-2">{dateValidation.phrase}</p> : null}
            <p className="mt-2">
              Composez d&apos;abord l&apos;affiche sans IA : modèles, couleurs, prix et export imprimable.
              Un fond généré reste facultatif
              {account?.previewSimulation
                ? " et, sur Preview, n'est qu'une simulation sans crédit débité."
                : ". 1 crédit image n'est débité qu'à l'enregistrement d'un fond généré."}
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <button type="button" onClick={() => setStep(3)} className="btn-secondary">
              Retour
            </button>
            <button
              type="button"
              onClick={composeWithoutAi}
              disabled={formLocked || !dateValidation.ok}
              className="btn-primary flex-1 disabled:opacity-60"
            >
              Composer sans IA
            </button>
            <button
              type="button"
              onClick={generateBackground}
              disabled={loading || formLocked || !account || !dateValidation.ok}
              className="btn-secondary flex-1 disabled:opacity-60"
            >
              {loading
                ? "Génération du fond…"
                : lockedByOps
                  ? "Indisponible pour le moment"
                  : lockedByPlan
                    ? `Réservé ${minPlanLabel("premium")}`
                    : account?.previewSimulation
                      ? "Fond de simulation Preview"
                      : "Fond IA facultatif"}
            </button>
          </div>
        </div>
      )}

      {step === 5 && (
        <div className="space-y-4">
          <div className="sticky top-2 z-10 -mx-1 flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-[color-mix(in_srgb,var(--card)_92%,transparent)] p-2 backdrop-blur-md">
            <button type="button" onClick={undo} disabled={!historyStack.length} className="btn-secondary disabled:opacity-50">
              Annuler
            </button>
            <button type="button" onClick={redo} disabled={!futureStack.length} className="btn-secondary disabled:opacity-50">
              Rétablir
            </button>
            <button
              type="button"
              onClick={() => pushHistory(buildDefaultPlvLayout(fields))}
              className="btn-secondary"
            >
              Réinitialiser
            </button>
            <p className="w-full text-[11px] text-muted sm:ml-auto sm:w-auto">
              Annuler / rétablir · Prix et dates restent exacts (overlay)
            </p>
          </div>

          <div>
            <p className="text-sm font-medium">Disposition</p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {PLV_COMPOSITIONS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => pushHistory(applyComposition(layout, item.id))}
                  className={`rounded-2xl border px-3 py-2 text-left text-sm ${
                    layout.composition === item.id
                      ? "border-accent bg-accent-soft"
                      : "border-line bg-white/5 text-muted"
                  }`}
                >
                  <p className="font-medium text-ink">{item.label}</p>
                  <p className="mt-1 text-xs">{item.description}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm font-medium">
              Titre
              <input
                value={layout.title}
                onChange={(event) => pushHistory({ ...layout, title: event.target.value })}
                className="field mt-2 text-sm"
              />
            </label>
            <label className="block text-sm font-medium">
              Badge
              <input
                value={layout.badge}
                onChange={(event) => pushHistory({ ...layout, badge: event.target.value })}
                className="field mt-2 text-sm"
              />
            </label>
          </div>
          <label className="block text-sm font-medium">
            Sous-titre
            <textarea
              value={layout.subtitle}
              onChange={(event) => pushHistory({ ...layout, subtitle: event.target.value })}
              className="field mt-2 text-sm"
              rows={2}
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm font-medium">
              Prix initial
              <input
                value={layout.priceOriginal}
                onChange={(event) => {
                  const priceOriginal = event.target.value;
                  const presentation = resolvePricePresentation({
                    priceOriginal,
                    pricePromo: layout.pricePromo,
                    displayMode: fields.priceDisplayMode,
                    customBadge: fields.customBadge,
                    roundMode: fields.discountRoundMode,
                  });
                  pushHistory({
                    ...layout,
                    priceOriginal,
                    badge:
                      fields.priceDisplayMode === "custom-badge"
                        ? fields.customBadge || layout.badge
                        : presentation.badge || layout.badge,
                    showBadge: presentation.showBadge,
                    showOriginalPrice: presentation.showOriginal,
                    showPricePanel: presentation.showPricePanel,
                  });
                  setFields((current) => ({
                    ...current,
                    priceOriginal,
                    discountPercent: presentation.discount && presentation.discount.ok
                      ? String(Math.round(presentation.discount.percent * 10) / 10)
                      : "",
                  }));
                }}
                className="field mt-2 text-sm"
              />
            </label>
            <label className="block text-sm font-medium">
              Prix promo
              <input
                value={layout.pricePromo}
                onChange={(event) => {
                  const pricePromo = event.target.value;
                  const presentation = resolvePricePresentation({
                    priceOriginal: layout.priceOriginal,
                    pricePromo,
                    displayMode: fields.priceDisplayMode,
                    customBadge: fields.customBadge,
                    roundMode: fields.discountRoundMode,
                  });
                  pushHistory({
                    ...layout,
                    pricePromo,
                    badge:
                      fields.priceDisplayMode === "custom-badge"
                        ? fields.customBadge || layout.badge
                        : presentation.badge || layout.badge,
                    showBadge: presentation.showBadge,
                    showOriginalPrice: presentation.showOriginal,
                    showPricePanel: presentation.showPricePanel,
                  });
                  setFields((current) => ({
                    ...current,
                    pricePromo,
                    discountPercent: presentation.discount && presentation.discount.ok
                      ? String(Math.round(presentation.discount.percent * 10) / 10)
                      : "",
                  }));
                }}
                className="field mt-2 text-sm"
              />
            </label>
          </div>

          <label className="block text-sm font-medium">
            Police
            <select
              value={layout.fontId}
              onChange={(event) =>
                pushHistory({ ...layout, fontId: event.target.value as PlvLayout["fontId"] })
              }
              className="field mt-2 text-sm"
            >
              {PLV_FONTS.map((font) => (
                <option key={font.id} value={font.id}>
                  {font.label}
                </option>
              ))}
            </select>
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm font-medium">
              Position titre ({layout.titleOffsetY})
              <input
                type="range"
                min={-30}
                max={30}
                value={layout.titleOffsetY}
                onChange={(event) => patchLayoutLive({ titleOffsetY: Number(event.target.value) })}
                onPointerUp={endContinuousEdit}
                onKeyUp={endContinuousEdit}
                className="mt-3 w-full"
              />
            </label>
            <label className="block text-sm font-medium">
              Position prix ({layout.priceOffsetY})
              <input
                type="range"
                min={-30}
                max={30}
                value={layout.priceOffsetY}
                onChange={(event) => patchLayoutLive({ priceOffsetY: Number(event.target.value) })}
                onPointerUp={endContinuousEdit}
                onKeyUp={endContinuousEdit}
                className="mt-3 w-full"
              />
            </label>
            <label className="block text-sm font-medium">
              Position badge ({layout.badgeOffsetY})
              <input
                type="range"
                min={-30}
                max={30}
                value={layout.badgeOffsetY}
                onChange={(event) => patchLayoutLive({ badgeOffsetY: Number(event.target.value) })}
                onPointerUp={endContinuousEdit}
                onKeyUp={endContinuousEdit}
                className="mt-3 w-full"
              />
            </label>
            <label className="block text-sm font-medium">
              Espacements ({layout.contentGap.toFixed(2)})
              <input
                type="range"
                min={70}
                max={140}
                value={Math.round(layout.contentGap * 100)}
                onChange={(event) => patchLayoutLive({ contentGap: Number(event.target.value) / 100 })}
                onPointerUp={endContinuousEdit}
                onKeyUp={endContinuousEdit}
                className="mt-3 w-full"
              />
            </label>
            <label className="block text-sm font-medium">
              Taille titre ({layout.titleSize})
              <input
                type="range"
                min={40}
                max={140}
                value={layout.titleSize}
                onChange={(event) => patchLayoutLive({ titleSize: Number(event.target.value) })}
                onPointerUp={endContinuousEdit}
                onKeyUp={endContinuousEdit}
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
                onChange={(event) => patchLayoutLive({ priceSize: Number(event.target.value) })}
                onPointerUp={endContinuousEdit}
                onKeyUp={endContinuousEdit}
                className="mt-3 w-full"
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm font-medium">
              Couleur principale
              <input
                type="color"
                value={layout.primaryColor}
                onChange={(event) => patchLayoutLive({ primaryColor: event.target.value })}
                onPointerUp={endContinuousEdit}
                onBlur={endContinuousEdit}
                className="mt-2 h-11 w-full cursor-pointer rounded-xl border border-line bg-transparent"
              />
            </label>
            <label className="block text-sm font-medium">
              Couleur secondaire
              <input
                type="color"
                value={layout.secondaryColor}
                onChange={(event) => patchLayoutLive({ secondaryColor: event.target.value })}
                onPointerUp={endContinuousEdit}
                onBlur={endContinuousEdit}
                className="mt-2 h-11 w-full cursor-pointer rounded-xl border border-line bg-transparent"
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-2">
            {(["left", "center", "right"] as const).map((align) => (
              <button
                key={align}
                type="button"
                onClick={() => pushHistory({ ...layout, contentAlign: align })}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                  layout.contentAlign === align ? "bg-accent text-white" : "bg-white/5 text-muted"
                }`}
              >
                {align === "left" ? "Gauche" : align === "right" ? "Droite" : "Centre"}
              </button>
            ))}
            <button
              type="button"
              onClick={() => pushHistory({ ...layout, showFrame: !layout.showFrame })}
              className="rounded-full bg-white/5 px-3 py-1.5 text-xs font-semibold text-muted"
            >
              {layout.showFrame ? "Masquer bordure" : "Bordure"}
            </button>
            <button
              type="button"
              onClick={() => pushHistory({ ...layout, showShapeAccent: !layout.showShapeAccent })}
              className="rounded-full bg-white/5 px-3 py-1.5 text-xs font-semibold text-muted"
            >
              {layout.showShapeAccent ? "Masquer forme" : "Forme décorative"}
            </button>
            <button
              type="button"
              onClick={() => setShowGuides((value) => !value)}
              className="rounded-full bg-white/5 px-3 py-1.5 text-xs font-semibold text-muted"
            >
              {showGuides ? "Masquer guides" : "Guides impression"}
            </button>
            <button
              type="button"
              onClick={() => setShowGrid((value) => !value)}
              className="rounded-full bg-white/5 px-3 py-1.5 text-xs font-semibold text-muted"
            >
              {showGrid ? "Masquer grille" : "Grille"}
            </button>
            <button
              type="button"
              onClick={() => setShowBeforeAfter((value) => !value)}
              className="rounded-full bg-white/5 px-3 py-1.5 text-xs font-semibold text-muted"
            >
              {showBeforeAfter ? "Aperçu final" : "Avant / après fond"}
            </button>
          </div>

          <div className="rounded-2xl border border-line bg-white/5 px-4 py-3 text-xs leading-5 text-muted">
            Export {format.label} · {format.exportWidth}×{format.exportHeight}px · ~{exportDpi} dpi estimés
            {format.category === "print"
              ? ` · ${format.widthMm}×${format.heightMm} mm · fond perdu ${format.bleedMm} mm`
              : ""}
            . La résolution d&apos;impression réelle dépend de l&apos;imprimante et du papier.
          </div>

          <div className="mobile-actions">
            <button
              type="button"
              onClick={saveCreation}
              disabled={saving || (!backgroundUrl && !localComposed) || localComposed}
              className="btn-primary w-full disabled:opacity-60 sm:flex-1 sm:w-auto"
            >
              {saving
                ? "Enregistrement…"
                : savedId
                  ? "Enregistré ✓"
                  : account?.previewSimulation
                    ? "Enregistrer (simulation Preview)"
                    : "Enregistrer (1 crédit image)"}
            </button>
            {localComposed ? (
              <p className="w-full text-xs leading-5 text-muted sm:w-auto">
                Export local disponible. L&apos;enregistrement bibliothèque demande un fond généré ou simulé.
              </p>
            ) : (
              <button
                type="button"
                onClick={regenerateBackground}
                disabled={loading}
                className="btn-secondary w-full disabled:opacity-60 sm:w-auto"
              >
                {loading ? "Régénération…" : "Régénérer le fond"}
              </button>
            )}
            <button type="button" onClick={prepareExportPreview} className="btn-secondary w-full sm:w-auto">
              Aperçu export
            </button>
            <button type="button" onClick={exportPng} className="btn-secondary w-full sm:w-auto">
              PNG
            </button>
            <button type="button" onClick={exportJpeg} className="btn-secondary w-full sm:w-auto">
              JPEG
            </button>
            <button type="button" onClick={exportPdf} className="btn-secondary w-full sm:w-auto">
              PDF
            </button>
            <button type="button" onClick={restart} className="btn-secondary w-full sm:w-auto">
              Recommencer
            </button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
      <section className="rise surface-card p-5 md:p-8">
        <div className="flex items-start gap-4">
          <ToolIcon slug="plv" />
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-turquoise">Outil</p>
            <h1 className="page-title mt-1 font-display tracking-tight">Affiches &amp; PLV IA</h1>
          </div>
        </div>
        <p className="mt-4 text-sm leading-6 text-muted">
          Promotions cohérentes, dates validées, suggestions IA et édition professionnelle — sans reconstruire
          votre brief.
        </p>
        <p className="mt-4 rounded-2xl bg-accent-soft px-4 py-3 text-sm text-accent-deep">
          {account
            ? account.isAdmin
              ? `Mode test administrateur · images ${account.quotas?.images.used ?? 0} / ${account.quotas?.images.limit ?? 0}`
              : `Offre ${planName(account.plan)} · images ${account.quotas?.images.used ?? 0} / ${account.quotas?.images.limit ?? 0}`
            : accountLoaded
              ? "Connectez-vous pour générer une affiche."
              : "Chargement de votre offre…"}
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

        {info ? (
          <div className="mt-4 rounded-2xl border border-turquoise/30 bg-turquoise/10 px-4 py-3 text-sm text-turquoise">
            {info}
          </div>
        ) : null}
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

      <section className="rise surface-card p-5 md:p-8" style={{ animationDelay: "80ms" }}>
        <h2 className="font-display text-2xl">Aperçu</h2>
        <p className="mt-2 text-sm text-muted">
          {format.label} · proportions respectées
          {discount.ok ? ` · ${discount.roundedLabel}` : ""}
        </p>
        <div className="mt-5 overflow-hidden rounded-2xl border border-line bg-[#050814]">
          <div className="relative w-full" style={{ paddingBottom: aspectPadding }}>
            {showBeforeAfter && beforeUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={beforeUrl} alt="Fond seul" className="absolute inset-0 h-full w-full object-contain opacity-90" />
            ) : previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={previewUrl}
                alt={layout.title || "Aperçu affiche"}
                className="absolute inset-0 h-full w-full object-contain"
              />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center px-6 text-center text-sm text-muted">
                L&apos;aperçu respectera les proportions du format choisi.
              </div>
            )}
          </div>
        </div>
        {exportPreviewUrl ? (
          <div className="mt-4">
            <p className="text-sm font-medium">Aperçu export</p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={exportPreviewUrl} alt="Aperçu export" className="mt-2 max-h-48 rounded-xl border border-line object-contain" />
          </div>
        ) : null}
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
