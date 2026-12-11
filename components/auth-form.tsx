"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { loginAccount, registerAccount } from "@/lib/account";

export function AuthForm({ mode }: { mode: "connexion" | "inscription" }) {
  const router = useRouter();
  const registering = mode === "inscription";
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setNotice("");
    try {
      if (registering) {
        const created = await registerAccount({ name, email, password });
        if (created.confirmationRequired) {
          setNotice("Compte créé. Confirmez votre e-mail, puis connectez-vous.");
          return;
        }
      } else {
        await loginAccount({ email, password });
      }
      router.push("/dashboard");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Une erreur est survenue.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="rise w-full rounded-3xl border border-line bg-card p-7 shadow-[0_20px_50px_rgba(26,24,20,0.04)]">
      <h1 className="font-display text-4xl tracking-tight">
        {registering ? "Créer votre espace" : "Bon retour"}
      </h1>
      <p className="mt-3 text-sm leading-6 text-muted">
        {registering
          ? "Le mot de passe est chiffré sur le serveur. Il n'est pas enregistré dans le navigateur."
          : "Retrouvez vos outils, votre offre et vos créations."}
      </p>

      <div className="mt-8 space-y-4">
        {registering && (
          <label className="block text-sm font-medium">
            Votre nom
            <input
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Camille Martin"
              className="mt-2 w-full rounded-2xl border border-line bg-white px-4 py-3 outline-none transition focus:border-pine"
            />
          </label>
        )}
        <label className="block text-sm font-medium">
          E-mail
          <input
            required
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="camille@commerce.fr"
            className="mt-2 w-full rounded-2xl border border-line bg-white px-4 py-3 outline-none transition focus:border-pine"
          />
        </label>
        <label className="block text-sm font-medium">
          Mot de passe
          <input
            required
            minLength={8}
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="8 caractères minimum"
            className="mt-2 w-full rounded-2xl border border-line bg-white px-4 py-3 outline-none transition focus:border-pine"
          />
        </label>
      </div>

      {notice && <p className="mt-4 rounded-2xl bg-sand px-4 py-3 text-sm text-pine">{notice}</p>}
      {error && <p className="mt-4 rounded-2xl bg-sand px-4 py-3 text-sm">{error}</p>}

      <button
        type="submit"
        disabled={loading}
        className="mt-6 w-full rounded-full bg-pine py-3 text-sm font-semibold text-white transition hover:bg-pine-deep disabled:opacity-60"
      >
        {loading ? "Vérification…" : registering ? "Créer mon compte" : "Se connecter"}
      </button>

      {!registering && (
        <p className="mt-4 text-center text-sm">
          <Link href="/mot-de-passe-oublie" className="text-pine">
            Mot de passe oublié
          </Link>
        </p>
      )}

      <p className="mt-5 text-center text-sm text-muted">
        {registering ? (
          <>
            Déjà un espace ?{" "}
            <Link href="/connexion" className="font-medium text-pine">
              Connexion
            </Link>
          </>
        ) : (
          <>
            Pas encore de compte ?{" "}
            <Link href="/inscription" className="font-medium text-pine">
              S'inscrire
            </Link>
          </>
        )}
      </p>
    </form>
  );
}
