"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { fetchAccount, fetchCreations, type Account, type Creation } from "@/lib/account";
import { getTool, planName, type Tool } from "@/lib/catalog";
import { AppShell } from "@/components/app-shell";

const inputClass =
  "mt-2 w-full rounded-2xl border border-line bg-white px-4 py-3 text-sm outline-none transition focus:border-pine";

function initialValues(tool: Tool) {
  return Object.fromEntries(
    tool.fields.map((field) => [field.name, field.type === "select" ? field.options?.[0] ?? "" : ""])
  );
}

function parseCalendar(content: string) {
  return content
    .split("\n")
    .map((line) => line.trim())
    .map((line) => {
      const match = line.match(
        /^(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\s*\|\s*(.+?)\s*\|\s*(.+)$/i
      );
      if (!match) return null;
      return { day: match[1], title: match[2], idea: match[3] };
    })
    .filter((item): item is { day: string; title: string; idea: string } => Boolean(item));
}

export function ToolScreen({ slug }: { slug: string }) {
  const tool = getTool(slug);

  if (!tool) {
    return (
      <AppShell>
        <div className="mx-auto max-w-xl rounded-3xl border border-line bg-card p-8">
          <h1 className="font-display text-3xl">Outil introuvable</h1>
          <Link href="/dashboard" className="mt-4 inline-block text-sm text-pine">
            Retour au tableau de bord
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <Workspace tool={tool} />
    </AppShell>
  );
}

function Workspace({ tool }: { tool: Tool }) {
  const [values, setValues] = useState<Record<string, string>>(() => initialValues(tool));
  const [result, setResult] = useState("");
  const [demo, setDemo] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [account, setAccount] = useState<Account | null>(null);
  const [history, setHistory] = useState<Creation[]>([]);
  const days = useMemo(() => (tool.slug === "calendrier" ? parseCalendar(result) : []), [result, tool.slug]);

  useEffect(() => {
    let active = true;
    Promise.all([fetchAccount(), fetchCreations(tool.slug).catch(() => [])]).then(([nextAccount, creations]) => {
      if (!active) return;
      setAccount(nextAccount);
      setHistory(creations);
      if (nextAccount?.shopName) {
        setValues((current) => ({
          ...current,
          commerce: current.commerce || nextAccount.shopName,
        }));
      }
    });
    return () => {
      active = false;
    };
  }, [tool.slug]);

  function restart() {
    setValues(initialValues(tool));
    setResult("");
    setDemo(false);
    setError("");
    setCopied(false);
  }

  async function generate() {
    setLoading(true);
    setError("");
    setResult("");
    setDemo(false);
    setCopied(false);

    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tool: tool.slug, fields: values }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "La génération a échoué.");
      }
      setResult(String(data.result ?? ""));
      setDemo(Boolean(data.demo));
      if (account) {
        setAccount({
          ...account,
          used: data.used,
          limit: data.limit,
          remaining: data.remaining,
        });
      }
      setHistory(await fetchCreations(tool.slug));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Une erreur est survenue.");
    } finally {
      setLoading(false);
    }
  }

  const locked = error.includes("inclus à partir");

  return (
    <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section className="rise rounded-3xl border border-line bg-card p-6 md:p-8">
        <p className="text-xs uppercase tracking-[0.16em] text-gold">Outil</p>
        <h1 className="mt-2 font-display text-4xl tracking-tight">{tool.title}</h1>
        <p className="mt-3 text-sm leading-6 text-muted">{tool.description}</p>
        <p className="mt-4 text-sm text-muted">
          {account
            ? `Offre ${planName(account.plan)} · ${account.used} ${account.used > 1 ? "utilisées" : "utilisée"} · ${account.remaining} ${account.remaining > 1 ? "restantes" : "restante"} · ${account.mode === "demo" ? "mode démo" : "mode réel"}`
            : "Connectez-vous pour générer un contenu."}
        </p>

        <div className="mt-8 space-y-4">
          {tool.fields.map((field) => (
            <label key={field.name} className="block text-sm font-medium">
              {field.label}
              {field.type === "select" ? (
                <select
                  value={values[field.name] ?? ""}
                  onChange={(event) => setValues({ ...values, [field.name]: event.target.value })}
                  className={inputClass}
                >
                  {field.options?.map((option) => (
                    <option key={option}>{option}</option>
                  ))}
                </select>
              ) : field.type === "textarea" ? (
                <textarea
                  value={values[field.name] ?? ""}
                  onChange={(event) => setValues({ ...values, [field.name]: event.target.value })}
                  placeholder={field.placeholder}
                  rows={4}
                  className={inputClass}
                />
              ) : (
                <input
                  value={values[field.name] ?? ""}
                  onChange={(event) => setValues({ ...values, [field.name]: event.target.value })}
                  placeholder={field.placeholder}
                  className={inputClass}
                />
              )}
            </label>
          ))}
        </div>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            onClick={generate}
            disabled={loading}
            className="flex-1 rounded-full bg-pine py-3 text-sm font-semibold text-white transition hover:bg-pine-deep disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? "Rédaction en cours…" : "Générer"}
          </button>
          <button
            type="button"
            onClick={restart}
            className="rounded-full border border-line px-5 py-3 text-sm font-medium transition hover:bg-sand"
          >
            Recommencer
          </button>
        </div>
      </section>

      <section className="rise rounded-3xl border border-line bg-card p-6 md:p-8" style={{ animationDelay: "80ms" }}>
        <h2 className="font-display text-2xl">Résultat</h2>
        {!result && !error && (
          <p className="mt-4 text-sm leading-6 text-muted">
            Le texte apparaîtra ici. Vous pourrez le copier et le retrouver dans Créations.
          </p>
        )}
        {demo && result && (
          <p className="mt-4 rounded-2xl border border-gold/40 bg-sand px-4 py-3 text-sm leading-6">
            Démonstration. Ce texte est un exemple préparé à l'avance à partir de vos champs. Il n'a pas été rédigé par l'IA.
          </p>
        )}
        {error && (
          <div className="mt-4 rounded-2xl bg-sand px-4 py-4 text-sm leading-6">
            <p>{error}</p>
            {locked && (
              <Link href="/tarifs" className="mt-3 inline-block font-semibold text-pine">
                Voir les abonnements
              </Link>
            )}
            {error.startsWith("Connectez-vous") && (
              <Link href="/connexion" className="mt-3 inline-block font-semibold text-pine">
                Se connecter
              </Link>
            )}
          </div>
        )}
        {result && days.length === 7 && (
          <ol className="mt-5 space-y-3">
            {days.map((day) => (
              <li key={day.day} className="rounded-2xl border border-line px-4 py-3">
                <p className="text-xs uppercase tracking-[0.14em] text-gold">{day.day}</p>
                <p className="mt-1 font-medium">{day.title}</p>
                <p className="mt-1 text-sm leading-6 text-muted">{day.idea}</p>
              </li>
            ))}
          </ol>
        )}
        {result && days.length !== 7 && (
          <p className="mt-5 whitespace-pre-line text-sm leading-7 text-ink">{result}</p>
        )}
        {result && (
          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(result);
              setCopied(true);
            }}
            className="mt-6 rounded-full border border-line px-5 py-2.5 text-sm font-medium transition hover:bg-sand"
          >
            {copied ? "Copié" : "Copier"}
          </button>
        )}
      </section>
      {history.length > 0 && (
        <section className="rounded-3xl border border-line bg-card p-6 lg:col-span-2">
          <h2 className="font-display text-2xl">Derniers résultats de cet outil</h2>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {history.slice(0, 4).map((creation) => (
              <article key={creation.id} className="rounded-2xl border border-line px-4 py-3">
                <p className="text-xs uppercase tracking-[0.14em] text-gold">
                  {creation.demo ? "Démonstration" : "Génération"}
                </p>
                <p className="mt-1 font-medium">{creation.title}</p>
                <p className="mt-2 line-clamp-3 text-sm leading-6 text-muted">{creation.content}</p>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
