"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { MarketingFooter } from "@/components/marketing-footer";
import { MarketingHeader } from "@/components/marketing-header";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);
    try {
      const response = await fetch("/api/auth/forgot", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(typeof data.error === "string" ? data.error : "La demande n'a pas abouti.");
        return;
      }
      setMessage(typeof data.message === "string" ? data.message : "");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <MarketingHeader />
      <main className="mx-auto flex w-full max-w-md flex-1 items-center px-5 py-16">
        <form onSubmit={submit} className="surface-card w-full p-8">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Sécurité</p>
          <h1 className="mt-3 font-display text-4xl tracking-tight">Mot de passe oublié</h1>
          <p className="mt-3 text-sm leading-6 text-muted">
            Indiquez l&apos;e-mail du compte. Le lien part seulement si un service d&apos;envoi est configuré.
          </p>
          <label className="mt-6 block text-sm font-medium">
            E-mail
            <input
              required
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="field mt-2"
              autoComplete="email"
            />
          </label>
          <button type="submit" disabled={loading} className="btn-primary mt-6 w-full disabled:opacity-60">
            {loading ? "Envoi…" : "Envoyer le lien"}
          </button>
          {error && (
            <p className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {error}
            </p>
          )}
          {message && <p className="mt-4 text-sm leading-6 text-muted">{message}</p>}
          <Link href="/connexion" className="mt-5 inline-block text-sm font-semibold text-accent">
            Retour à la connexion
          </Link>
        </form>
      </main>
      <MarketingFooter />
    </div>
  );
}
