"use client";

import { FormEvent, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { FEEDBACK_KINDS, feedbackKindLabel, type FeedbackKind } from "@/lib/feedback/validate";

export default function RetoursPage() {
  const [kind, setKind] = useState<FeedbackKind>("problem");
  const [body, setBody] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind,
          body,
          pagePath: "/retours",
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Envoi impossible.");
        return;
      }
      setNotice(data.notice);
      setBody("");
    } catch {
      setError("Envoi impossible. Vérifiez votre connexion puis réessayez.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-turquoise">Testeurs</p>
        <h1 className="page-title mt-2 font-display tracking-tight">Vos retours</h1>
        <p className="mt-3 text-sm leading-6 text-muted">
          Dites-nous ce qui bloque, ce qui vous aide, ou ce qu&apos;il faudrait améliorer. Le message
          est lié à votre compte. Nous ne demandons ni téléphone, ni adresse, ni nom de client.
        </p>
        <form onSubmit={submit} className="mt-8 space-y-4 rounded-3xl border border-line bg-card p-6">
          <fieldset>
            <legend className="text-sm font-medium">Type de retour</legend>
            <div className="mt-3 grid gap-2">
              {FEEDBACK_KINDS.map((value) => (
                <label
                  key={value}
                  className={`rounded-2xl border px-4 py-3 text-sm ${
                    kind === value ? "border-accent bg-accent-soft" : "border-line"
                  }`}
                >
                  <input
                    type="radio"
                    name="kind"
                    className="mr-2"
                    checked={kind === value}
                    onChange={() => setKind(value)}
                  />
                  {feedbackKindLabel(value)}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="block text-sm font-medium">
            Votre message
            <textarea
              required
              minLength={10}
              maxLength={1000}
              rows={6}
              value={body}
              onChange={(event) => setBody(event.target.value)}
              placeholder="Exemple : je n'ai pas compris où voir mes crédits restants."
              className="field mt-2"
            />
          </label>
          {error ? (
            <p className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">
              {error}
            </p>
          ) : null}
          {notice ? (
            <p className="rounded-2xl border border-accent/20 bg-accent-soft px-4 py-3 text-sm text-accent-deep">
              {notice}
            </p>
          ) : null}
          <button type="submit" disabled={busy} className="btn-primary w-full disabled:opacity-60">
            {busy ? "Envoi…" : "Envoyer mon retour"}
          </button>
        </form>
      </div>
    </AppShell>
  );
}
