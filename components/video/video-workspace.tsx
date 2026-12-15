"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { fetchAccount, type Account } from "@/lib/account";
import { AppShell } from "@/components/app-shell";
import { PlanGate } from "@/components/plan-gate";
import { getTool } from "@/lib/catalog";

type JobState = {
  id: string;
  status: string;
  format: string;
  provider: string;
  isMock?: boolean;
  error: string | null;
  liveBilled: boolean;
  hasVideo?: boolean;
  downloadable?: boolean;
  previewUrl?: string | null;
};

export function VideoWorkspace() {
  const tool = getTool("videos")!;
  const [account, setAccount] = useState<Account | null>(null);
  const [ready, setReady] = useState(false);
  const [liveEnabled, setLiveEnabled] = useState(false);
  const [providerId, setProviderId] = useState<string | null>(null);
  const [isMock, setIsMock] = useState(false);
  const [fields, setFields] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      tool.fields.map((f) => [f.name, f.type === "select" ? f.options?.[0] ?? "" : ""]),
    ),
  );
  const [job, setJob] = useState<JobState | null>(null);
  const [ownerProof, setOwnerProof] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void fetchAccount().then(setAccount);
    void fetch("/api/media/video", { credentials: "same-origin" })
      .then((r) => r.json())
      .then((data) => {
        setReady(Boolean(data.ready));
        setLiveEnabled(Boolean(data.liveEnabled));
        setProviderId(typeof data.providerId === "string" ? data.providerId : null);
        setIsMock(Boolean(data.isMock));
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!job?.id || job.status === "completed" || job.status === "failed") return;
    const proofQuery = ownerProof
      ? `&ownerProof=${encodeURIComponent(ownerProof)}`
      : "";
    const t = setInterval(() => {
      void fetch(`/api/media/video?jobId=${encodeURIComponent(job.id)}${proofQuery}`, {
        credentials: "same-origin",
      })
        .then((r) => r.json())
        .then((data) => {
          if (data.job) setJob(data.job);
        })
        .catch(() => undefined);
    }, 1500);
    return () => clearInterval(t);
  }, [job?.id, job?.status, ownerProof]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setInfo("");
    const response = await fetch("/api/media/video", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create", tool: "videos", fields }),
    });
    const data = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) {
      setError(typeof data.error === "string" ? data.error : "Création impossible.");
      return;
    }
    setOwnerProof(typeof data.ownerProof === "string" ? data.ownerProof : "");
    setJob(data.job);
    setInfo(typeof data.notice === "string" ? data.notice : "Job créé.");
  }

  async function saveCompleted() {
    if (!job?.id) return;
    setBusy(true);
    const response = await fetch("/api/media/video", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "save",
        jobId: job.id,
        ownerProof,
        title: fields.produit || "Vidéo IA",
      }),
    });
    const data = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) {
      setError(typeof data.error === "string" ? data.error : "Sauvegarde impossible.");
      return;
    }
    if (typeof data.previewUrl === "string") {
      setJob((prev) =>
        prev
          ? { ...prev, previewUrl: data.previewUrl, downloadable: true, hasVideo: true }
          : prev,
      );
    }
    setInfo(typeof data.notice === "string" ? data.notice : "Vidéo sauvegardée.");
  }

  async function cancelJob() {
    if (!job?.id) return;
    setBusy(true);
    const response = await fetch("/api/media/video", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "cancel", jobId: job.id, ownerProof }),
    });
    const data = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok || !data.ok) {
      setError(typeof data.notice === "string" ? data.notice : "Annulation impossible.");
      return;
    }
    setJob((prev) => (prev ? { ...prev, status: "cancelled", error: data.notice ?? null } : prev));
    setInfo(typeof data.notice === "string" ? data.notice : "Job annulé.");
  }

  const jobIsMock = Boolean(job?.isMock || job?.provider === "mock");

  const workspace = (
      <div className="mx-auto max-w-3xl space-y-6">
        <section className="surface-card p-5 md:p-8">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-turquoise">Pro / Business</p>
          <h1 className="page-title mt-1 font-display">Vidéos IA</h1>
          <p className="mt-3 text-sm text-muted">
            Générateur réel via fournisseur serveur. Aucun appel payant sans{" "}
            <code className="text-xs">VIDEO_LIVE_ENABLED=1</code>. Quota débité uniquement après
            sauvegarde d&apos;une vidéo terminée.
          </p>
          <p className="mt-2 text-xs text-muted">
            Fournisseur : {providerId ?? "non configuré"} · prêt : {ready ? "oui" : "non"} · Live
            payant : {liveEnabled ? "oui" : "non"} · Quota : {account?.quotas?.videos.used ?? 0}/
            {account?.quotas?.videos.limit ?? 0}
          </p>
          {isMock ? (
            <p
              className="mt-4 rounded-2xl border border-amber-400/50 bg-amber-500/10 p-4 text-sm text-amber-100"
              role="status"
            >
              Mode <strong>MOCK</strong> actif — simulation technique uniquement. Aucun fichier MP4
              réel, aucune facturation, ne confondez pas avec une génération Sora live.
            </p>
          ) : null}
          {!ready ? (
            <p className="mt-4 rounded-2xl border border-line bg-white/5 p-4 text-sm text-muted">
              Configurez <code>VIDEO_PROVIDER=openai</code> (ou <code>mock</code> hors Production) sur
              Preview. Voir <code>.env.example</code>.
            </p>
          ) : null}
          {error ? <p className="mt-4 text-sm text-rose-300">{error}</p> : null}
          {info ? <p className="mt-4 text-sm text-turquoise">{info}</p> : null}
        </section>

        <form onSubmit={onSubmit} className="surface-card grid gap-3 p-5 md:p-6">
          {tool.fields.map((field) => (
            <label key={field.name} className="text-sm">
              {field.label}
              {field.type === "textarea" ? (
                <textarea
                  className="field mt-1 text-sm"
                  rows={4}
                  value={fields[field.name] ?? ""}
                  onChange={(e) => setFields({ ...fields, [field.name]: e.target.value })}
                  required={field.name === "description"}
                />
              ) : field.type === "select" ? (
                <select
                  className="field mt-1 text-sm"
                  value={fields[field.name] ?? ""}
                  onChange={(e) => setFields({ ...fields, [field.name]: e.target.value })}
                >
                  {(field.options ?? []).map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  className="field mt-1 text-sm"
                  value={fields[field.name] ?? ""}
                  onChange={(e) => setFields({ ...fields, [field.name]: e.target.value })}
                />
              )}
            </label>
          ))}
          <button type="submit" className="btn-primary mt-2 disabled:opacity-60" disabled={busy || !ready}>
            {isMock ? "Lancer une simulation mock" : "Lancer la génération"}
          </button>
        </form>

        {job ? (
          <section className="surface-card space-y-3 p-5 md:p-6">
            <h2 className="font-display text-xl">Job vidéo</h2>
            <p className="text-sm text-muted">
              Statut : <strong className="text-ink">{job.status}</strong> · format {job.format} ·{" "}
              {job.provider}
              {jobIsMock ? " · MOCK (pas une vraie vidéo)" : ""}
              {job.liveBilled ? " · appel live" : " · sans facturation live"}
            </p>
            {job.error ? <p className="text-sm text-rose-300">{job.error}</p> : null}
            {job.status === "completed" && jobIsMock ? (
              <p className="rounded-2xl border border-amber-400/40 bg-amber-500/10 p-3 text-sm text-amber-100">
                Job mock terminé. Aucune sauvegarde ni débit de crédit — ce n&apos;est pas un média
                réel.
              </p>
            ) : null}
            {job.status === "queued" || job.status === "processing" ? (
              <button
                type="button"
                className="btn-secondary text-sm disabled:opacity-60"
                disabled={busy}
                onClick={() => void cancelJob()}
              >
                Annuler (sans débit)
              </button>
            ) : null}
            {job.status === "completed" && !jobIsMock ? (
              <button
                type="button"
                className="btn-primary text-sm disabled:opacity-60"
                disabled={busy}
                onClick={() => void saveCompleted()}
              >
                Sauvegarder dans Mes créations (débite 1 crédit)
              </button>
            ) : null}
            {job.previewUrl && job.downloadable ? (
              <p className="text-sm">
                <a
                  href={job.previewUrl}
                  className="font-semibold text-accent"
                  target="_blank"
                  rel="noreferrer"
                >
                  Prévisualiser / télécharger (URL signée)
                </a>
              </p>
            ) : null}
            <p className="text-sm">
              <Link href="/creations" className="font-semibold text-accent">
                Voir mes créations
              </Link>
            </p>
          </section>
        ) : null}
      </div>
  );

  return (
    <AppShell>
      <PlanGate
        plan={account?.plan}
        required="pro"
        toolSlug="videos"
        isAdmin={account?.isAdmin}
        runtimeReady={ready}
        preview={workspace}
      >
        {workspace}
      </PlanGate>
    </AppShell>
  );
}
