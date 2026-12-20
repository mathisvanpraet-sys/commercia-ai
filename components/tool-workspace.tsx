"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { fetchAccountDetailed, fetchCreations, type Account, type Creation } from "@/lib/account";
import { orgFetch, readConfirmedOrganizationId } from "@/lib/org/org-api";
import { getToolAccess, isToolOperational } from "@/lib/billing/plan-access";
import { getTool, minPlanLabel, planAllows, planName, type Tool } from "@/lib/catalog";
import { LIBRARY_PERSIST_FAILED_NOTICE, toolQuotaStatusLine } from "@/lib/preview-copy";
import { parseImageContent } from "@/lib/media/image-content";
import { resolveImageFormat } from "@/lib/media/image-formats";
import {
  buildOverlayFromFields,
  composeImageWithOverlay,
  downloadBlob,
  OVERLAY_LAYOUT_OPTIONS,
  overlayHasContent,
  type OverlayLayoutId,
} from "@/lib/media/image-overlay";
import { AppShell } from "@/components/app-shell";
import { AvisWorkspace } from "@/components/avis/avis-workspace";
import { CalendarWorkspace } from "@/components/calendar/calendar-workspace";
import { PlanGate } from "@/components/plan-gate";
import { PlvWorkspace } from "@/components/plv/plv-workspace";
import { ShopifyWorkspace } from "@/components/shopify/shopify-workspace";
import { ToolIcon } from "@/components/tool-icon";
import { VideoWorkspace } from "@/components/video/video-workspace";
import { readActiveEstablishment } from "@/lib/org/establishment-context";

const inputClass = "field mt-2 text-sm";

function initialValues(tool: Tool) {
  return Object.fromEntries(
    tool.fields.map((field) => [field.name, field.type === "select" ? field.options?.[0] ?? "" : ""])
  );
}

function parseCalendar(content: string) {
  return content
    .split("\n")
    .map((line) => line.trim())
    .map((line) => {
      const match = line.match(
        /^(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\s*\|\s*(.+?)\s*\|\s*(.+)$/i
      );
      if (!match) return null;
      return { day: match[1], title: match[2], idea: match[3] };
    })
    .filter((item): item is { day: string; title: string; idea: string } => Boolean(item));
}

function creationPreview(creation: Creation) {
  const image = parseImageContent(creation.content);
  if (image) {
    return image.dataUrl ?? null;
  }
  return null;
}

export function ToolScreen({ slug }: { slug: string }) {
  const tool = getTool(slug);

  if (!tool || tool.listed === false) {
    return (
      <AppShell>
        <div className="surface-card mx-auto max-w-xl p-8">
          <h1 className="font-display text-3xl">Outil introuvable</h1>
          <p className="mt-2 text-sm text-muted">
            Cet outil n&apos;est pas proposé dans le catalogue. Utilisez Instagram, Facebook ou
            Descriptions.
          </p>
          <Link href="/dashboard" className="mt-4 inline-block text-sm font-semibold text-accent">
            Retour au tableau de bord
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      {tool.slug === "plv" ? (
        <PlvWorkspace />
      ) : tool.slug === "calendrier" ? (
        <CalendarWorkspace />
      ) : tool.slug === "avis" ? (
        <AvisWorkspace />
      ) : tool.slug === "videos" ? (
        <VideoWorkspace />
      ) : tool.slug === "shopify" ? (
        <ShopifyWorkspace />
      ) : (
        <Workspace tool={tool} />
      )}
    </AppShell>
  );
}

function Workspace({ tool }: { tool: Tool }) {
  const access = getToolAccess(tool.slug);
  const isImageTool = access?.kind === "image";
  const searchParams = useSearchParams();
  const [values, setValues] = useState<Record<string, string>>(() => initialValues(tool));
  const [result, setResult] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [imageTitle, setImageTitle] = useState("");
  const [demo, setDemo] = useState(false);
  const [persistWarning, setPersistWarning] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [account, setAccount] = useState<Account | null>(null);
  const [accountUnavailable, setAccountUnavailable] = useState(false);
  const [history, setHistory] = useState<Creation[]>([]);
  const [overlayLayout, setOverlayLayout] = useState<OverlayLayoutId>("bottom-bar");
  const [composedUrl, setComposedUrl] = useState("");
  const [composing, setComposing] = useState(false);
  const [composeError, setComposeError] = useState("");
  const days = useMemo(() => (tool.slug === "calendrier" ? parseCalendar(result) : []), [result, tool.slug]);
  const displayImageUrl = composedUrl || imageUrl;

  const prefillKey = searchParams.get("prefill") === "1" ? `${tool.slug}:${searchParams.toString()}` : "";
  const [appliedPrefillKey, setAppliedPrefillKey] = useState("");
  if (prefillKey && prefillKey !== appliedPrefillKey) {
    setAppliedPrefillKey(prefillKey);
    setValues((current) => {
      const next = { ...current };
      for (const field of tool.fields) {
        const fromQuery = searchParams.get(field.name);
        if (typeof fromQuery === "string" && fromQuery.trim()) {
          next[field.name] = fromQuery.slice(0, field.type === "textarea" ? 1200 : 400);
        }
      }
      return next;
    });
  }

  useEffect(() => {
    let active = true;
    Promise.all([fetchAccountDetailed(), fetchCreations(tool.slug).catch(() => [])]).then(
      ([accountResult, creations]) => {
        if (!active) return;
        setAccount(accountResult.account);
        setAccountUnavailable(Boolean(accountResult.unavailable));
        setHistory(creations);
        if (accountResult.account?.shopName) {
          setValues((current) => ({
            ...current,
            commerce: current.commerce || accountResult.account!.shopName,
          }));
        }
      },
    );
    return () => {
      active = false;
    };
  }, [tool.slug]);

  function restart() {
    setValues(initialValues(tool));
    setResult("");
    setImageUrl("");
    setImageTitle("");
    setDemo(false);
    setPersistWarning("");
    setError("");
    setCopied(false);
    setComposedUrl("");
    setComposeError("");
  }

  async function downloadImage(preferComposed = true) {
    const source = preferComposed && composedUrl ? composedUrl : imageUrl;
    if (!source) return;
    const response = await fetch(source);
    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = `${(imageTitle || tool.slug).replace(/[^\w\-]+/g, "_").slice(0, 60)}.png`;
    anchor.click();
    URL.revokeObjectURL(objectUrl);
  }

  async function applyExactOverlay() {
    if (!imageUrl || !isImageTool) return;
    const format = resolveImageFormat(values.format ?? "");
    if (!format) {
      setComposeError("Format d'image inconnu pour la composition.");
      return;
    }
    const overlay = buildOverlayFromFields(values, overlayLayout);
    if (!overlayHasContent(overlay)) {
      setComposeError("Ajoutez un prix, un slogan, une date ou le nom du commerce pour composer le texte.");
      return;
    }
    setComposing(true);
    setComposeError("");
    try {
      const blob = await composeImageWithOverlay({
        imageUrl,
        width: format.width,
        height: format.height,
        overlay,
        mime: "image/png",
      });
      if (composedUrl) URL.revokeObjectURL(composedUrl);
      setComposedUrl(URL.createObjectURL(blob));
    } catch (cause) {
      setComposeError(cause instanceof Error ? cause.message : "Composition impossible.");
    } finally {
      setComposing(false);
    }
  }

  async function exportComposedJpeg() {
    if (!imageUrl) return;
    const format = resolveImageFormat(values.format ?? "");
    if (!format) return;
    const overlay = buildOverlayFromFields(values, overlayLayout);
    try {
      const blob = await composeImageWithOverlay({
        imageUrl,
        width: format.width,
        height: format.height,
        overlay,
        mime: "image/jpeg",
        quality: 0.92,
      });
      downloadBlob(blob, `${(imageTitle || tool.slug).replace(/[^\w\-]+/g, "_").slice(0, 60)}.jpg`);
    } catch (cause) {
      setComposeError(cause instanceof Error ? cause.message : "Export JPEG impossible.");
    }
  }

  async function generate() {
    const missing = tool.fields.find((field) => !(values[field.name] ?? "").trim());
    if (missing) {
      setError(`Renseignez le champ « ${missing.label} » avant de créer.`);
      return;
    }
    setLoading(true);
    setError("");
    setResult("");
    setImageUrl("");
    setImageTitle("");
    setDemo(false);
    setPersistWarning("");
    setCopied(false);
    setComposedUrl("");
    setComposeError("");

    try {
      const endpoint = isImageTool ? "/api/media/image" : "/api/generate";
      const activeEstablishmentId = readActiveEstablishment(readConfirmedOrganizationId())?.id ?? null;
      const response = await orgFetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tool: tool.slug,
          fields: values,
          ...(activeEstablishmentId ? { establishmentId: activeEstablishmentId } : {}),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "La génération a échoué.");
      }

      const persisted =
        data.persisted === true ||
        (typeof data.creationId === "string" && data.creationId.length > 0) ||
        (typeof data.id === "string" && data.id.length > 0);
      if (data.persisted === false || (!persisted && (data.demo === true || account?.previewSimulation))) {
        setPersistWarning(LIBRARY_PERSIST_FAILED_NOTICE);
      }

      if (isImageTool) {
        const url = typeof data.imageUrl === "string" ? data.imageUrl : "";
        if (!url) throw new Error("Aucune image n'a été renvoyée.");
        setImageUrl(url);
        setImageTitle(typeof data.title === "string" ? data.title : tool.title);
        if (account) {
          const images = data.quotas?.images ?? {
            used: data.used,
            limit: data.limit,
            remaining: data.remaining,
          };
          setAccount({
            ...account,
            quotas: {
              text: account.quotas?.text ?? {
                used: account.used,
                limit: account.limit,
                remaining: account.remaining,
              },
              images: {
                used: Number(images.used ?? 0),
                limit: Number(images.limit ?? 0),
                remaining: Number(images.remaining ?? 0),
              },
              videos: account.quotas?.videos ?? { used: 0, limit: 0, remaining: 0 },
            },
          });
        }
      } else {
        setResult(String(data.result ?? ""));
        setDemo(Boolean(data.demo));
        if (account) {
          setAccount({
            ...account,
            used: data.used,
            limit: data.limit,
            remaining: data.remaining,
            quotas: account.quotas
              ? {
                  ...account.quotas,
                  text: {
                    used: Number(data.used ?? account.used),
                    limit: Number(data.limit ?? account.limit),
                    remaining: Number(data.remaining ?? account.remaining),
                  },
                }
              : account.quotas,
          });
        }
      }
      setHistory(await fetchCreations(tool.slug));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Une erreur est survenue.");
    } finally {
      setLoading(false);
    }
  }

  const lockedByPlan =
    Boolean(account) && !account!.isAdmin && !planAllows(account!.plan, tool.minPlan);
  const lockedByOps =
    Boolean(account) && !account!.isAdmin && !isToolOperational(tool.slug);
  const formLocked = lockedByPlan || lockedByOps;
  const locked = formLocked || error.includes("inclus à partir") || error.includes("pas encore opérationnel");

  const formBody = (
    <>
      <div className="mt-8 space-y-4">
        {tool.fields.map((field) => (
          <label key={field.name} className="block text-sm font-medium">
            {field.label}
            {field.type === "select" ? (
              <select
                value={values[field.name] ?? ""}
                onChange={(event) => setValues({ ...values, [field.name]: event.target.value })}
                className={inputClass}
              >
                {field.options?.map((option) => (
                  <option key={option}>{option}</option>
                ))}
              </select>
            ) : field.type === "textarea" ? (
              <textarea
                value={values[field.name] ?? ""}
                onChange={(event) => setValues({ ...values, [field.name]: event.target.value })}
                placeholder={field.placeholder}
                rows={4}
                className={inputClass}
              />
            ) : (
              <input
                value={values[field.name] ?? ""}
                onChange={(event) => setValues({ ...values, [field.name]: event.target.value })}
                placeholder={field.placeholder}
                className={inputClass}
              />
            )}
          </label>
        ))}
      </div>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <button
          type="button"
          onClick={generate}
          disabled={loading || formLocked || !account}
          className="btn-primary flex-1 disabled:opacity-60"
        >
          {loading
            ? isImageTool
              ? "Création du visuel…"
              : "Rédaction en cours…"
            : lockedByOps
              ? "Indisponible pour le moment"
              : lockedByPlan
                ? `Réservé ${minPlanLabel(tool.minPlan)}`
                : isImageTool
                  ? "Créer le visuel"
                  : "Créer ma publication"}
        </button>
        <button type="button" onClick={restart} className="btn-secondary">
          Recommencer
        </button>
      </div>
    </>
  );

  return (
    <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section className="rise surface-card p-6 md:p-8">
        <div className="flex items-start gap-4">
          <ToolIcon slug={tool.slug} />
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-warm">Outil</p>
            <h1 className="page-title mt-1 font-display tracking-tight">{tool.title}</h1>
          </div>
        </div>
        <p className="mt-4 text-sm leading-6 text-muted">{tool.description}</p>
        <p className="mt-4 rounded-2xl bg-accent-soft px-4 py-3 text-sm text-accent-deep">
          {account
            ? toolQuotaStatusLine(account, planName(account.plan))
            : accountUnavailable
              ? "Compte temporairement indisponible. Rechargez la page pour réessayer."
              : "Chargement de votre offre…"}
        </p>

        {formLocked ? (
          <div className="mt-6">
            <PlanGate
              plan={account?.plan}
              required={tool.minPlan}
              toolSlug={tool.slug}
              isAdmin={account?.isAdmin}
              preview={formBody}
            >
              {formBody}
            </PlanGate>
          </div>
        ) : (
          formBody
        )}
      </section>

      <section className="rise surface-card p-6 md:p-8" style={{ animationDelay: "80ms" }}>
        <h2 className="font-display text-2xl">Résultat</h2>
        {!result && !imageUrl && !error && (
          <p className="mt-4 text-sm leading-6 text-muted">
            {isImageTool
              ? "Le visuel apparaîtra ici. Vous pourrez le télécharger et le retrouver dans Créations."
              : "Le texte apparaîtra ici. Vous pourrez le copier et le retrouver dans Créations."}
          </p>
        )}
        {demo && result && (
          <p className="mt-4 rounded-2xl border border-warm/40 bg-warm-soft px-4 py-3 text-sm leading-6">
            Démonstration. Ce texte est un exemple préparé à l&apos;avance à partir de vos champs. Il n&apos;a
            pas été rédigé par l&apos;IA.
          </p>
        )}
        {persistWarning && (result || imageUrl) && (
          <p className="mt-4 rounded-2xl border border-warm/40 bg-warm-soft px-4 py-3 text-sm leading-6" role="status">
            {persistWarning}
          </p>
        )}
        {error && (
          <div className="mt-4 rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-4 text-sm leading-6 text-rose-100">
            <p>{error}</p>
            {locked && (
              <Link href="/tarifs" className="mt-3 inline-block font-semibold text-accent">
                Voir les abonnements
              </Link>
            )}
            {error.startsWith("Connectez-vous") && (
              <Link href="/connexion" className="mt-3 inline-block font-semibold text-accent">
                Se connecter
              </Link>
            )}
          </div>
        )}
        {displayImageUrl && (
          <div className="mt-5 overflow-hidden rounded-2xl border border-line bg-sand/30">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={displayImageUrl}
              alt={imageTitle || "Visuel publicitaire"}
              className="mx-auto max-h-[28rem] w-auto object-contain"
            />
          </div>
        )}
        {imageUrl && isImageTool && (
          <div className="mt-5 space-y-3 rounded-2xl border border-line bg-white/5 p-4">
            <p className="text-sm font-semibold text-ink">Texte exact (composition hybride)</p>
            <p className="text-xs leading-5 text-muted">
              Prix, slogan, date et nom du commerce sont superposés de façon déterministe — pas d&apos;écriture
              approximative par le modèle d&apos;image.
            </p>
            <label className="block text-sm">
              Disposition
              <select
                value={overlayLayout}
                onChange={(event) => setOverlayLayout(event.target.value as OverlayLayoutId)}
                className={inputClass}
              >
                {OVERLAY_LAYOUT_OPTIONS.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <button
                type="button"
                onClick={applyExactOverlay}
                disabled={composing}
                className="btn-primary disabled:opacity-60"
              >
                {composing ? "Composition…" : "Appliquer le texte exact"}
              </button>
              {composedUrl && (
                <button type="button" onClick={() => setComposedUrl("")} className="btn-secondary">
                  Voir l&apos;image brute
                </button>
              )}
              <button type="button" onClick={() => downloadImage(true)} className="btn-secondary">
                Télécharger PNG
              </button>
              <button type="button" onClick={exportComposedJpeg} className="btn-secondary">
                Export JPEG
              </button>
            </div>
            {composeError && (
              <p className="text-sm text-warm" role="alert">
                {composeError}
              </p>
            )}
          </div>
        )}
        {result && days.length === 7 && (
          <ol className="mt-5 space-y-3">
            {days.map((day) => (
              <li key={day.day} className="rounded-2xl border border-line bg-sand/40 px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-warm">{day.day}</p>
                <p className="mt-1 font-medium">{day.title}</p>
                <p className="mt-1 text-sm leading-6 text-muted">{day.idea}</p>
              </li>
            ))}
          </ol>
        )}
        {result && days.length !== 7 && (
          <p className="mt-5 whitespace-pre-line text-sm leading-7 text-ink">{result}</p>
        )}
        {result && !imageUrl && (
          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(result);
              setCopied(true);
            }}
            className="btn-secondary mt-6"
          >
            {copied ? "Copié" : "Copier"}
          </button>
        )}
      </section>
      {history.length > 0 && (
        <section className="surface-card p-6 lg:col-span-2">
          <h2 className="font-display text-2xl">Derniers résultats de cet outil</h2>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {history.slice(0, 4).map((creation) => {
              const previewUrl = creation.imageUrl || creationPreview(creation);
              return (
                <article key={creation.id} className="rounded-2xl border border-line bg-white/5 px-4 py-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-warm">
                    {creation.demo ? "Démonstration" : isImageTool ? "Visuel" : "Génération"}
                  </p>
                  <p className="mt-1 font-medium">{creation.title}</p>
                  {previewUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={previewUrl}
                      alt={creation.title}
                      className="mt-3 max-h-40 w-full rounded-xl object-cover"
                    />
                  ) : (
                    <p className="mt-2 line-clamp-3 text-sm leading-6 text-muted">{creation.content}</p>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
