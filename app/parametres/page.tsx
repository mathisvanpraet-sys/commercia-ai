"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { BillingReturnNotice } from "@/components/billing-return-notice";
import {
  fetchAccount,
  logoutAccount,
  openBillingPortal,
  updateAccount,
  type Account,
} from "@/lib/account";
import { planName } from "@/lib/catalog";
import { useRouter } from "next/navigation";

export default function SettingsPage() {
  const router = useRouter();
  const [account, setAccount] = useState<Account | null>(null);
  const [name, setName] = useState("");
  const [shopName, setShopName] = useState("");
  const [mode, setMode] = useState<"demo" | "live">("demo");
  const [message, setMessage] = useState("");
  const [verifyNote, setVerifyNote] = useState("");
  const [verifyPath, setVerifyPath] = useState("");
  const [portalBusy, setPortalBusy] = useState(false);
  const [portalError, setPortalError] = useState("");

  useEffect(() => {
    fetchAccount().then((next) => {
      if (!next) return;
      setAccount(next);
      setName(next.name);
      setShopName(next.shopName);
      setMode(next.mode);
    });
  }, []);

  async function save(event: FormEvent) {
    event.preventDefault();
    try {
      const next = await updateAccount({ name, shopName, mode });
      setAccount(next);
      setName(next.name);
      setShopName(next.shopName);
      setMode(next.mode);
      setMessage("Préférences enregistrées.");
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Enregistrement impossible.");
    }
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl">
        <p className="text-xs uppercase tracking-[0.18em] text-gold">Compte</p>
        <h1 className="page-title mt-2 font-display tracking-tight">Paramètres</h1>
        <p className="mt-3 text-sm leading-6 text-muted">
          Le mot de passe est géré par Supabase. Il n&apos;est pas enregistré dans le navigateur.
          {" "}
          {account?.emailVerified
            ? "L'adresse e-mail est confirmée."
            : "L'adresse e-mail n'est pas encore confirmée. Vous pouvez demander un e-mail de confirmation ci-dessous (l'envoi dépend de la configuration e-mail du projet Supabase)."}
        </p>
        {account && !account.emailVerified && (
          <div className="mt-4">
            <button
              type="button"
              onClick={async () => {
                const response = await fetch("/api/auth/verification", { method: "POST" });
                const data = await response.json();
                setVerifyNote(data.message ?? data.error ?? "");
                setVerifyPath(typeof data.previewPath === "string" ? data.previewPath : "");
              }}
              className="rounded-full border border-line px-5 py-2.5 text-sm"
            >
              Renvoyer l&apos;e-mail de confirmation
            </button>
            {verifyNote && <p className="mt-3 text-sm leading-6 text-muted">{verifyNote}</p>}
            {verifyPath && (
              <Link href={verifyPath} className="mt-2 inline-block text-sm text-pine">
                Ouvrir le lien local
              </Link>
            )}
          </div>
        )}

        <form onSubmit={save} className="mt-8 space-y-5 rounded-3xl border border-line bg-card p-6 md:p-8">
          <label className="block text-sm font-medium">
            Nom
            <input value={name} onChange={(event) => setName(event.target.value)} className="mt-2 w-full rounded-2xl border border-line bg-white px-4 py-3 outline-none focus:border-pine" />
          </label>
          <label className="block text-sm font-medium">
            Nom du commerce
            <input value={shopName} onChange={(event) => setShopName(event.target.value)} placeholder="Repris dans les outils" className="mt-2 w-full rounded-2xl border border-line bg-white px-4 py-3 outline-none focus:border-pine" />
          </label>
          <fieldset>
            <legend className="text-sm font-medium">Mode de génération</legend>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className={`rounded-2xl border px-4 py-3 text-sm ${mode === "demo" ? "border-pine bg-sand" : "border-line"}`}>
                <input type="radio" name="mode" checked={mode === "demo"} onChange={() => setMode("demo")} className="mr-2" />
                Démo, sans OpenAI
              </label>
              <label className={`rounded-2xl border px-4 py-3 text-sm ${mode === "live" ? "border-pine bg-sand" : "border-line"}`}>
                <input type="radio" name="mode" checked={mode === "live"} onChange={() => setMode("live")} className="mr-2" />
                Réel, avec l'API
              </label>
            </div>
          </fieldset>
          <button type="submit" className="rounded-full bg-pine px-5 py-3 text-sm font-semibold text-white">
            Enregistrer
          </button>
          {message && <p className="text-sm text-pine">{message}</p>}
        </form>

        {account?.isAdmin && (
          <section className="mt-6 rounded-3xl border border-pine/30 bg-sand p-6">
            <h2 className="font-display text-2xl">Mode test administrateur</h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              Accès serveur à tous les outils (Premium, Pro, Business) avec un quota de test séparé
              ({account.used} / {account.limit} utilisées · {account.remaining} restantes). Les
              générations admin appellent OpenAI en mode réel. L&apos;abonnement client affiché
              ci-dessous n&apos;est pas modifié. Aucun paiement n&apos;est déclenché.
            </p>
          </section>
        )}

        <BillingReturnNotice kind="success" />

        <section className="mt-6 rounded-3xl border border-line bg-card p-6">
          <h2 className="font-display text-2xl">Abonnement</h2>
          <p className="mt-2 text-sm text-muted">
            Offre {account ? planName(account.plan) : "Free"} ·{" "}
            {account
              ? account.isAdmin
                ? `quota client inchangé · test admin ${account.used} / ${account.limit} utilisées · ${account.remaining} restantes`
                : `${account.used} / ${account.limit} utilisées · ${account.remaining} restantes`
              : "—"}{" "}
            ce mois-ci. Les offres payantes sont confirmées uniquement après le webhook Stripe.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link href="/tarifs" className="rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-white">
              Voir les offres
            </Link>
            <button
              type="button"
              disabled={portalBusy || !account?.billing?.hasCustomer}
              onClick={async () => {
                setPortalError("");
                setPortalBusy(true);
                try {
                  const url = await openBillingPortal();
                  window.location.assign(url);
                } catch (cause) {
                  setPortalError(
                    cause instanceof Error ? cause.message : "Portail de facturation indisponible.",
                  );
                  setPortalBusy(false);
                }
              }}
              className="rounded-full border border-line px-5 py-2.5 text-sm disabled:cursor-not-allowed disabled:opacity-50"
            >
              {portalBusy ? "Ouverture…" : "Gérer le paiement (Stripe)"}
            </button>
            <Link href="/creations" className="rounded-full border border-line px-5 py-2.5 text-sm">
              Historique
            </Link>
            <button
              type="button"
              onClick={async () => {
                await logoutAccount();
                router.push("/");
              }}
              className="rounded-full border border-line px-5 py-2.5 text-sm"
            >
              Se déconnecter
            </button>
          </div>
          {!account?.billing?.hasCustomer && (
            <p className="mt-3 text-xs text-muted">
              Le portail Stripe s&apos;active après une première souscription payante.
            </p>
          )}
          {portalError && (
            <p className="mt-3 text-sm text-warm" role="alert">
              {portalError}
            </p>
          )}
        </section>
      </div>
    </AppShell>
  );
}
