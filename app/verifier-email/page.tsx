"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { MarketingFooter } from "@/components/marketing-footer";
import { MarketingHeader } from "@/components/marketing-header";

function VerifyForm() {
  const token = useSearchParams().get("jeton") ?? "";
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function confirm() {
    setError("");
    const response = await fetch("/api/auth/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "Confirmation impossible.");
      return;
    }
    setMessage(data.message);
  }

  return (
    <div className="w-full rounded-3xl border border-line bg-card p-7">
      <h1 className="font-display text-4xl tracking-tight">Confirmer l'e-mail</h1>
      <p className="mt-3 text-sm leading-6 text-muted">
        Cette confirmation reste locale. Aucun message n'est envoyé à votre boîte mail.
      </p>
      {error && <p className="mt-4 text-sm">{error}</p>}
      {message && <p className="mt-4 text-sm text-pine">{message}</p>}
      <button type="button" onClick={confirm} className="mt-6 w-full rounded-full bg-pine py-3 text-sm font-semibold text-white">
        Confirmer cette adresse
      </button>
      <Link href="/parametres" className="mt-4 inline-block text-sm text-pine">
        Retour aux paramètres
      </Link>
    </div>
  );
}

export default function VerifyPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <MarketingHeader />
      <main className="mx-auto flex w-full max-w-md flex-1 items-center px-5 py-16">
        <Suspense>
          <VerifyForm />
        </Suspense>
      </main>
      <MarketingFooter />
    </div>
  );
}
