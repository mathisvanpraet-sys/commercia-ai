"use client";

import { FormEvent, useState } from "react";
import { MarketingFooter } from "@/components/marketing-footer";
import { MarketingHeader } from "@/components/marketing-header";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");
    const response = await fetch("/api/auth/forgot", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const data = await response.json();
    if (!response.ok) {
      setError(typeof data.error === "string" ? data.error : "La demande n'a pas abouti.");
      return;
    }
    setMessage(typeof data.message === "string" ? data.message : "");
  }

  return (
    <div className="flex min-h-screen flex-col">
      <MarketingHeader />
      <main className="mx-auto flex w-full max-w-md flex-1 items-center px-5 py-16">
        <form onSubmit={submit} className="w-full rounded-3xl border border-line bg-card p-7">
          <h1 className="font-display text-4xl tracking-tight">Mot de passe oublié</h1>
          <p className="mt-3 text-sm leading-6 text-muted">
            Indiquez l'e-mail du compte. Le lien part seulement si un service d'envoi est configuré.
          </p>
          <label className="mt-6 block text-sm font-medium">
            E-mail
            <input
              required
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="mt-2 w-full rounded-2xl border border-line bg-white px-4 py-3 outline-none focus:border-pine"
            />
          </label>
          <button type="submit" className="mt-6 w-full rounded-full bg-pine py-3 text-sm font-semibold text-white">
            Envoyer le lien
          </button>
          {error && <p className="mt-4 text-sm">{error}</p>}
          {message && <p className="mt-4 text-sm leading-6 text-muted">{message}</p>}
        </form>
      </main>
      <MarketingFooter />
    </div>
  );
}
