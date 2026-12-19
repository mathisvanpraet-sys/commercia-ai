"use client";

import { FormEvent, useState } from "react";
import { MarketingFooter } from "@/components/marketing-footer";
import { MarketingHeader } from "@/components/marketing-header";

export default function ContactPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setNotice("");
    const response = await fetch("/api/contact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, message }),
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "Envoi impossible.");
      return;
    }
    setNotice(data.notice);
    setMessage("");
  }

  return (
    <div className="min-h-screen">
      <MarketingHeader />
      <main id="contenu-principal" tabIndex={-1} className="mx-auto max-w-xl px-5 py-16 outline-none">
        <p className="text-xs uppercase tracking-[0.18em] text-gold">Assistance</p>
        <h1 className="page-title mt-3 font-display tracking-tight">Contact</h1>
        <p className="mt-4 text-sm leading-6 text-muted">
          Support commercial et technique. Le message est enregistré dans la base du projet. Aucun
          e-mail n&apos;est envoyé tant qu&apos;une adresse d&apos;assistance n&apos;est pas renseignée
          dans les mentions légales.
        </p>
        <form onSubmit={submit} className="mt-8 space-y-4 rounded-3xl border border-line bg-card p-6">
          <div>
            <label htmlFor="contact-name" className="text-sm font-medium text-ink">
              Votre nom
            </label>
            <input
              id="contact-name"
              name="name"
              required
              autoComplete="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Camille Martin"
              className="mt-2 w-full rounded-2xl border border-line px-4 py-3"
            />
          </div>
          <div>
            <label htmlFor="contact-email" className="text-sm font-medium text-ink">
              E-mail
            </label>
            <input
              id="contact-email"
              name="email"
              required
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="camille@commerce.fr"
              className="mt-2 w-full rounded-2xl border border-line px-4 py-3"
            />
          </div>
          <div>
            <label htmlFor="contact-message" className="text-sm font-medium text-ink">
              Votre message
            </label>
            <textarea
              id="contact-message"
              name="message"
              required
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="Comment pouvons-nous vous aider ?"
              rows={5}
              className="mt-2 w-full rounded-2xl border border-line px-4 py-3"
            />
          </div>
          {error ? (
            <p role="alert" className="text-sm text-warm">
              {error}
            </p>
          ) : null}
          {notice ? (
            <p role="status" className="text-sm text-pine">
              {notice}
            </p>
          ) : null}
          <button type="submit" className="rounded-full bg-pine px-5 py-3 text-sm font-semibold text-white">
            Envoyer
          </button>
        </form>
      </main>
      <MarketingFooter />
    </div>
  );
}
