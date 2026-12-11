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

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    const response = await fetch("/api/auth/reset", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "Réinitialisation impossible.");
      return;
    }
    setMessage(data.message);
  }

  return (
    <form onSubmit={submit} className="w-full rounded-3xl border border-line bg-card p-7">
      <h1 className="font-display text-4xl tracking-tight">Nouveau mot de passe</h1>
      <p className="mt-3 text-sm leading-6 text-muted">
        Le nouveau mot de passe est enregistré par Supabase. Il n'est pas conservé dans le navigateur.
      </p>
      <label className="mt-6 block text-sm font-medium">
        Nouveau mot de passe
        <input
          required
          minLength={8}
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="mt-2 w-full rounded-2xl border border-line bg-white px-4 py-3 outline-none focus:border-pine"
        />
      </label>
      {error && <p className="mt-4 text-sm">{error}</p>}
      {message && <p className="mt-4 text-sm text-pine">{message}</p>}
      <button type="submit" className="mt-6 w-full rounded-full bg-pine py-3 text-sm font-semibold text-white">
        Enregistrer
      </button>
      <Link href="/connexion" className="mt-4 inline-block text-sm text-pine">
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
        <Suspense>
          <ResetForm />
        </Suspense>
      </main>
      <MarketingFooter />
    </div>
  );
}
