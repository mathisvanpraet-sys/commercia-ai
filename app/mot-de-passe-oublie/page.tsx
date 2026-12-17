"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { AuthShell } from "@/components/auth-shell";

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
    <AuthShell>
      <form onSubmit={submit} className="surface-card w-full p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Sécurité</p>
        <h1 className="mt-3 font-display text-4xl tracking-tight">Mot de passe oublié</h1>
        <p className="mt-3 text-sm leading-6 text-muted">
          Indiquez l&apos;e-mail du compte. Pendant le soft-launch, la réinitialisation peut être
          temporairement suspendue tant que SMTP Auth n&apos;est pas validé — un message clair
          s&apos;affiche alors (ce n&apos;est pas un bug de votre boîte mail).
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
          <p className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">
            {error}
          </p>
        )}
        {message && <p className="mt-4 text-sm leading-6 text-muted">{message}</p>}
        <Link href="/connexion" className="mt-5 inline-block text-sm font-semibold text-accent">
          Retour à la connexion
        </Link>
      </form>
    </AuthShell>
  );
}
