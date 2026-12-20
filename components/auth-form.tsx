"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  fetchAccountDetailed,
  loginAccount,
  registerAccount,
  resendSignupVerification,
} from "@/lib/account";
import { safeNextPath } from "@/lib/auth/redirects";

function isUnconfirmedLoginError(message: string) {
  const text = message.toLowerCase();
  return text.includes("confirmez votre e-mail") || text.includes("email not confirmed");
}

export function AuthForm({ mode }: { mode: "connexion" | "inscription" }) {
  const searchParams = useSearchParams();
  const registering = mode === "inscription";
  const nextPath = useMemo(() => {
    const requested = safeNextPath(searchParams.get("next"));
    const plan = searchParams.get("plan");
    if (
      requested === "/dashboard" &&
      (plan === "premium" || plan === "pro" || plan === "business")
    ) {
      return `/tarifs?plan=${encodeURIComponent(plan)}`;
    }
    return requested;
  }, [searchParams]);
  const confirmed = searchParams.get("confirme") === "1";
  const linkError = searchParams.get("erreur") === "lien";

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [error, setError] = useState(
    linkError ? "Ce lien est invalide ou a expiré. Demandez-en un nouveau ou reconnectez-vous." : "",
  );
  const [notice, setNotice] = useState(
    confirmed ? "E-mail confirmé. Vous pouvez vous connecter." : "",
  );
  const [loading, setLoading] = useState(false);
  const [awaitingConfirmation, setAwaitingConfirmation] = useState(false);
  const [needsConfirmationResend, setNeedsConfirmationResend] = useState(false);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (registering || !confirmed) return;
    let active = true;
    fetchAccountDetailed()
      .then((result) => {
        if (!active || !result.account) return;
        window.location.assign(nextPath);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [confirmed, nextPath, registering]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setNotice("");
    setNeedsConfirmationResend(false);
    try {
      if (registering) {
        if (!ageConfirmed) {
          setError("L'inscription est réservée aux personnes de 18 ans ou plus.");
          setLoading(false);
          return;
        }
        const created = await registerAccount({ name, email, password, ageConfirmed: true });
        if (created.confirmationRequired) {
          setAwaitingConfirmation(true);
          setNotice(
            "Compte créé. Confirmez votre e-mail (pensez à vérifier les spams), puis connectez-vous.",
          );
          setLoading(false);
          return;
        }
      } else {
        await loginAccount({ email, password });
      }
      // Navigation complète pour que les cookies Supabase soient bien pris en compte.
      window.location.assign(nextPath);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Une erreur est survenue.";
      setError(message);
      if (!registering && isUnconfirmedLoginError(message)) {
        setNeedsConfirmationResend(true);
      }
      setLoading(false);
    }
  }

  async function resendConfirmation() {
    if (!email.trim()) {
      setError("Indiquez l'e-mail utilisé à l'inscription.");
      return;
    }
    setResending(true);
    setError("");
    try {
      const result = await resendSignupVerification(email.trim());
      setNotice(result.message || "Nouveau lien de confirmation demandé.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Renvoi impossible.");
    } finally {
      setResending(false);
    }
  }

  const showResendConfirmation =
    (registering && awaitingConfirmation) || (!registering && needsConfirmationResend);

  return (
    <form
      onSubmit={submit}
      className="rise surface-card w-full p-8 shadow-[0_28px_70px_rgba(15,23,42,0.1)]"
      noValidate={false}
    >
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
        {registering ? "Inscription" : "Connexion"}
      </p>
      <h1 className="mt-3 font-display text-4xl tracking-tight text-ink">
        {registering ? "Créer votre espace" : "Bon retour"}
      </h1>
      <p className="mt-3 text-sm leading-6 text-muted">
        {registering
          ? "Créez votre espace en quelques secondes. Offre Free : découverte de la plateforme, 5 textes par mois. Après connexion, le tableau de bord vous guide vers votre première création."
          : "Retrouvez vos studios, vos quotas et votre bibliothèque."}
      </p>

      <div className="mt-8 space-y-4">
        {registering && (
          <label className="block text-sm font-medium text-ink">
            Votre nom
            <input
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Camille Martin"
              className="field mt-2"
              autoComplete="name"
            />
          </label>
        )}
        <label className="block text-sm font-medium text-ink">
          E-mail
          <input
            required
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="camille@commerce.fr"
            className="field mt-2"
            autoComplete="email"
          />
        </label>
        <label className="block text-sm font-medium text-ink">
          Mot de passe
          <input
            required
            minLength={8}
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="8 caractères minimum"
            className="field mt-2"
            autoComplete={registering ? "new-password" : "current-password"}
          />
        </label>
        {registering && (
          <label className="flex items-start gap-3 text-sm leading-6 text-ink">
            <input
              required
              type="checkbox"
              checked={ageConfirmed}
              onChange={(event) => setAgeConfirmed(event.target.checked)}
              className="mt-1"
            />
            <span>
              J&apos;ai 18 ans ou plus. Les{" "}
              <Link href="/conditions" className="font-medium text-accent hover:text-accent-deep">
                conditions d&apos;utilisation
              </Link>{" "}
              restent un brouillon non opposable.
            </span>
          </label>
        )}
      </div>

      {notice && (
        <p className="mt-4 rounded-2xl border border-accent/20 bg-accent-soft px-4 py-3 text-sm text-accent-deep">
          {notice}
        </p>
      )}
      {error && (
        <p className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">
          {error}
        </p>
      )}

      <button type="submit" disabled={loading} className="btn-primary mt-6 w-full disabled:opacity-60">
        {loading ? "Vérification…" : registering ? "Créer mon compte" : "Se connecter"}
      </button>

      {showResendConfirmation && (
        <button
          type="button"
          disabled={resending}
          onClick={() => void resendConfirmation()}
          className="btn-secondary mt-3 w-full disabled:opacity-60"
        >
          {resending ? "Envoi…" : "Renvoyer l'e-mail de confirmation"}
        </button>
      )}

      {!registering && (
        <p className="mt-4 text-center text-sm">
          <Link href="/mot-de-passe-oublie" className="font-medium text-accent hover:text-accent-deep">
            Mot de passe oublié
          </Link>
        </p>
      )}

      <p className="mt-5 text-center text-sm text-muted">
        {registering ? (
          <>
            Déjà un espace ?{" "}
            <Link
              href={`/connexion?next=${encodeURIComponent(nextPath)}`}
              className="font-semibold text-accent hover:text-accent-deep"
            >
              Connexion
            </Link>
          </>
        ) : (
          <>
            Pas encore de compte ?{" "}
            <Link
              href={`/inscription?next=${encodeURIComponent(nextPath)}`}
              className="font-semibold text-accent hover:text-accent-deep"
            >
              S&apos;inscrire
            </Link>
          </>
        )}
      </p>
    </form>
  );
}
