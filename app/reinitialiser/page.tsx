"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useState } from "react";
import { MarketingFooter } from "@/components/marketing-footer";
import { MarketingHeader } from "@/components/marketing-header";

function ResetForm() {
  const lienInvalide = useSearchParams().get("erreur") === "lien";
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState(
    lienInvalide ? "Ce lien est invalide ou a expiré. Demandez-en un nouveau." : ""
  );
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const response = await fetch("/api/auth/reset", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Réinitialisation impossible.");
        return;
      }
      setMessage(data.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="surface-card w-full p-8">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Sécurité</p>
      <h1 className="mt-3 font-display text-4xl tracking-tight">Nouveau mot de passe</h1>
      <p className="mt-3 text-sm leading-6 text-muted">
        Le nouveau mot de passe est enregistré par Supabase. Il n&apos;est pas conservé dans le navigateur.
      </p>
      <label className="mt-6 block text-sm font-medium">
        Nouveau mot de passe
        <input
          required
          minLength={8}
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="field mt-2"
          autoComplete="new-password"
        />
      </label>
      {error && (
        <p className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </p>
      )}
      {message && (
        <p className="mt-4 rounded-2xl border border-accent/20 bg-accent-soft px-4 py-3 text-sm text-accent-deep">
          {message}
        </p>
      )}
      <button type="submit" disabled={loading} className="btn-primary mt-6 w-full disabled:opacity-60">
        {loading ? "Enregistrement…" : "Enregistrer"}
      </button>
      <Link href="/connexion" className="mt-4 inline-block text-sm font-semibold text-accent">
        Retour à la connexion
      </Link>
    </form>
  );
}

export default function ResetPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <MarketingHeader />
      <main className="mx-auto flex w-full max-w-md flex-1 items-center px-5 py-16">
        <Suspense fallback={<div className="surface-card h-80 w-full animate-pulse" />}>
          <ResetForm />
        </Suspense>
      </main>
      <MarketingFooter />
    </div>
  );
}
