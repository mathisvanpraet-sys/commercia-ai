"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { BillingReturnNotice } from "@/components/billing-return-notice";
import {
  fetchAccountDetailed,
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
  const [deletePhrase, setDeletePhrase] = useState("");
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [deleteAck, setDeleteAck] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchAccountDetailed().then((result) => {
      if (result.unavailable) {
        setLoadError(result.error || "Compte temporairement indisponible. Rechargez la page.");
        return;
      }
      const next = result.account;
      if (!next) return;
      setAccount(next);
      setName(next.name);
      setShopName(next.shopName);
      setMode(next.mode);
    });
  }, []);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (saving || !account) return;
    setSaving(true);
    setMessage("");
    try {
      const next = await updateAccount({ name, shopName, mode });
      setAccount(next);
      setName(next.name);
      setShopName(next.shopName);
      setMode(next.mode);
      setMessage("Préférences enregistrées.");
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Enregistrement impossible.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl">
        <p className="text-xs uppercase tracking-[0.18em] text-gold">Compte</p>
        <h1 className="page-title mt-2 font-display tracking-tight">Paramètres</h1>
        {loadError ? (
          <p className="mt-4 rounded-2xl border border-warm/40 bg-warm/10 px-4 py-3 text-sm" role="alert">
            {loadError}
          </p>
        ) : null}
        {account?.plan === "business" || account?.isAdmin ? (
          <p className="mt-4 text-sm">
            <Link href="/parametres/equipe" className="font-semibold text-accent">
              Gérer l&apos;équipe →
            </Link>
            {" · "}
            <Link href="/etablissements" className="font-semibold text-accent">
              Établissements
            </Link>
            {" · "}
            <Link href="/marketing" className="font-semibold text-accent">
              Marketing
            </Link>
          </p>
        ) : null}
        <p className="mt-3 text-sm leading-6 text-muted">
          Le mot de passe est géré par Supabase. Il n&apos;est pas enregistré dans le navigateur.
          {" "}
          {!account
            ? "Chargement du statut e-mail…"
            : account.emailVerified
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
            <p className="mt-2 text-xs leading-5 text-muted">
              {!account
                ? "Chargement du mode de génération…"
                : account.previewSimulation
                  ? "Preview : les générations restent des simulations. Le mode réel n'appelle pas d'IA facturable et aucun crédit n'est débité."
                  : "Recommandé pour découvrir Commercia : restez en démo pour les textes. Passez en réel pour une génération IA texte (1 crédit si succès). Les visuels et affiches ne suivent pas le mode démo : ils consomment un crédit image en cas de succès."}
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className={`rounded-2xl border px-4 py-3 text-sm ${mode === "demo" ? "border-pine bg-sand" : "border-line"}`}>
                <input type="radio" name="mode" checked={mode === "demo"} onChange={() => setMode("demo")} className="mr-2" />
                Démo texte, sans OpenAI (ne consomme pas vos crédits texte)
              </label>
              <label className={`rounded-2xl border px-4 py-3 text-sm ${mode === "live" ? "border-pine bg-sand" : "border-line"}`}>
                <input type="radio" name="mode" checked={mode === "live"} onChange={() => setMode("live")} className="mr-2" />
                {!account
                  ? "Chargement…"
                  : account.previewSimulation
                    ? "Réel (bloqué sur Preview : simulation uniquement)"
                    : "Réel, avec l'API (1 crédit par génération réussie)"}
              </label>
            </div>
          </fieldset>
          <button
            type="submit"
            disabled={saving || !account}
            className="rounded-full bg-pine px-5 py-3 text-sm font-semibold text-white disabled:opacity-60"
          >
            {saving ? "Enregistrement…" : "Enregistrer"}
          </button>
          {message && <p className="text-sm text-pine">{message}</p>}
        </form>

        {account?.isAdmin && (
          <section className="mt-6 rounded-3xl border border-pine/30 bg-sand p-6">
            <h2 className="font-display text-2xl">Mode test administrateur</h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              Accès serveur à tous les outils (Premium, Pro, Business) avec un quota de test séparé
              ({account.used} / {account.limit} utilisées · {account.remaining} restantes). Les
              générations admin {account.previewSimulation ? "restent simulées sur Preview" : "appellent OpenAI en mode réel"}. L&apos;abonnement client affiché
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
                : `textes ${account.quotas?.text.used ?? account.used} / ${account.quotas?.text.limit ?? account.limit} · images ${account.quotas?.images.used ?? 0} / ${account.quotas?.images.limit ?? 0} · vidéos indisponibles`
              : "—"}{" "}
            ce mois-ci.{" "}
            {!account
              ? "Chargement de l'abonnement…"
              : account.previewSimulation
                ? "Bêta Preview : aucun paiement n'est demandé."
                : "Les offres payantes sont confirmées uniquement après le webhook Stripe."}
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link href="/tarifs" className="rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-white">
              Voir les offres
            </Link>
            {account && !account.previewSimulation && (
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
            )}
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
          {account && !account.previewSimulation && !account.billing?.hasCustomer && (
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

        <section className="mt-6 rounded-3xl border border-rose-400/30 bg-rose-500/5 p-6">
          <h2 className="font-display text-2xl text-rose-100">Supprimer mon compte</h2>
          <p className="mt-2 text-sm leading-6 text-muted">
            Cette action efface vos créations, anonymise votre profil et supprime votre accès. Les
            preuves de facturation Stripe peuvent être conservées pour obligations légales. Annulez
            d&apos;abord un abonnement actif via le portail si nécessaire. Validation juridique
            recommandée avant ouverture au public.
          </p>
          <label className="mt-4 flex items-start gap-2 text-sm text-muted">
            <input
              type="checkbox"
              checked={deleteAck}
              onChange={(event) => setDeleteAck(event.target.checked)}
              className="mt-1"
            />
            Je comprends que la suppression est définitive pour mon accès et mes créations.
          </label>
          <label className="mt-4 block text-sm font-medium">
            Tapez exactement <span className="text-rose-200">SUPPRIMER MON COMPTE</span>
            <input
              value={deletePhrase}
              onChange={(event) => setDeletePhrase(event.target.value)}
              className="mt-2 w-full rounded-2xl border border-line bg-white/5 px-4 py-3 outline-none focus:border-warm"
              autoComplete="off"
            />
          </label>
          <button
            type="button"
            disabled={deleteBusy || !deleteAck || deletePhrase !== "SUPPRIMER MON COMPTE"}
            onClick={async () => {
              setDeleteError("");
              setDeleteBusy(true);
              try {
                const response = await fetch("/api/account/delete", {
                  method: "POST",
                  credentials: "same-origin",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ confirmation: deletePhrase }),
                });
                const data = await response.json().catch(() => ({}));
                if (!response.ok) {
                  throw new Error(
                    typeof data.error === "string" ? data.error : "Suppression impossible.",
                  );
                }
                window.location.assign("/");
              } catch (cause) {
                setDeleteError(cause instanceof Error ? cause.message : "Suppression impossible.");
                setDeleteBusy(false);
              }
            }}
            className="mt-4 rounded-full border border-rose-400/40 bg-rose-500/20 px-5 py-2.5 text-sm font-semibold text-rose-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {deleteBusy ? "Suppression…" : "Supprimer définitivement mon compte"}
          </button>
          {deleteError && (
            <p className="mt-3 text-sm text-warm" role="alert">
              {deleteError}
            </p>
          )}
        </section>
      </div>
    </AppShell>
  );
}
