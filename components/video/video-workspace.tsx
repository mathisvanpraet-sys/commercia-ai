"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { fetchAccount, type Account } from "@/lib/account";
import { AppShell } from "@/components/app-shell";
import { getTool } from "@/lib/catalog";

type JobState = {
  id: string;
  status: string;
  format: string;
  provider: string;
  error: string | null;
  liveBilled: boolean;
};

export function VideoWorkspace() {
  const tool = getTool("videos")!;
  const [account, setAccount] = useState<Account | null>(null);
  const [ready, setReady] = useState(false);
  const [liveEnabled, setLiveEnabled] = useState(false);
  const [fields, setFields] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      tool.fields.map((f) => [f.name, f.type === "select" ? f.options?.[0] ?? "" : ""]),
    ),
  );
  const [job, setJob] = useState<JobState | null>(null);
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
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!job?.id || job.status === "completed" || job.status === "failed") return;
    const t = setInterval(() => {
      void fetch(`/api/media/video?jobId=${encodeURIComponent(job.id)}`, {
        credentials: "same-origin",
      })
        .then((r) => r.json())
        .then((data) => {
          if (data.job) setJob(data.job);
        })
        .catch(() => undefined);
    }, 1500);
    return () => clearInterval(t);
  }, [job?.id, job?.status]);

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
      body: JSON.stringify({ action: "save", jobId: job.id, title: fields.produit || "Vidéo IA" }),
    });
    const data = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) {
      setError(typeof data.error === "string" ? data.error : "Sauvegarde impossible.");
      return;
    }
    setInfo(typeof data.notice === "string" ? data.notice : "Vidéo sauvegardée.");
  }

  return (
    <AppShell>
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
            Fournisseur prêt : {ready ? "oui" : "non"} · Live payant : {liveEnabled ? "oui" : "non"} ·
            Quota vidéos : {account?.quotas?.videos.used ?? 0}/{account?.quotas?.videos.limit ?? 0}
          </p>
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
            Lancer la génération
          </button>
        </form>

        {job ? (
          <section className="surface-card space-y-3 p-5 md:p-6">
            <h2 className="font-display text-xl">Job vidéo</h2>
            <p className="text-sm text-muted">
              Statut : <strong className="text-ink">{job.status}</strong> · format {job.format} ·{" "}
              {job.provider}
              {job.liveBilled ? " · appel live" : " · sans facturation live"}
            </p>
            {job.error ? <p className="text-sm text-rose-300">{job.error}</p> : null}
            {job.status === "completed" ? (
              <button
                type="button"
                className="btn-primary text-sm disabled:opacity-60"
                disabled={busy}
                onClick={() => void saveCompleted()}
              >
                Sauvegarder dans Mes créations (débite 1 crédit)
              </button>
            ) : null}
            <p className="text-sm">
              <Link href="/creations" className="font-semibold text-accent">
                Voir mes créations
              </Link>
            </p>
          </section>
        ) : null}
      </div>
    </AppShell>
  );
}
