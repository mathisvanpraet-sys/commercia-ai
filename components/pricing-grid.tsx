"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { plans, type PlanId } from "@/lib/catalog";
import { fetchAccount } from "@/lib/account";
import { orgFetch } from "@/lib/org/org-api";

const paidPlans = new Set<PlanId>(["premium", "pro", "business"]);

export function PricingGrid({
  previewBeta = false,
  checkoutPending = false,
}: {
  previewBeta?: boolean;
  checkoutPending?: boolean;
}) {
  const router = useRouter();
  const [loadingPlan, setLoadingPlan] = useState<PlanId | null>(null);
  const [error, setError] = useState("");

  async function choosePaid(plan: PlanId) {
    if (loadingPlan) return;
    setError("");
    if (previewBeta) {
      setError("Bêta Preview : aucun paiement n'est demandé. Consultez les formules sans souscrire.");
      return;
    }

    const account = await fetchAccount();
    if (!account) {
      router.push(`/inscription?plan=${encodeURIComponent(plan)}`);
      return;
    }

    if (!paidPlans.has(plan)) {
      setError("Offre payante inconnue.");
      return;
    }

    setLoadingPlan(plan);
    try {
      const response = await orgFetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (response.status === 409 && data.usePortal === true) {
          throw new Error(
            typeof data.error === "string"
              ? `${data.error} Ouvrez « Gérer l'abonnement » depuis le tableau de bord.`
              : "Abonnement déjà actif — utilisez le portail client.",
          );
        }
        throw new Error(
          typeof data.error === "string"
            ? data.error
            : "Le paiement n'a pas pu être préparé. Réessayez dans un instant.",
        );
      }
      if (typeof data.url !== "string" || !data.url.startsWith("https://")) {
        throw new Error("La page de paiement n'a pas pu être ouverte.");
      }
      window.location.assign(data.url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Le paiement n'a pas pu être préparé.");
      setLoadingPlan(null);
    }
  }

  return (
    <div>
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
        {plans.map((plan, index) => (
          <article
            key={plan.id}
            style={{ animationDelay: `${index * 80}ms` }}
            className={`rise flex flex-col rounded-[1.5rem] border p-7 transition duration-300 hover:-translate-y-1 ${
              plan.highlighted
                ? "border-transparent bg-gradient-to-br from-accent to-accent-deep text-white shadow-[0_24px_50px_rgba(15,118,110,0.28)]"
                : "border-line bg-card shadow-[var(--shadow)]"
            }`}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl">{plan.name}</h3>
              {plan.highlighted && (
                <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-medium">
                  Offre recommandée
                </span>
              )}
            </div>
            <p className={`mt-3 min-h-12 text-sm leading-6 ${plan.highlighted ? "text-white/75" : "text-muted"}`}>
              {plan.description}
            </p>
            <p className="mt-6">
              <span className="font-display text-4xl">{plan.price}</span>
              <span className={`ml-2 text-sm ${plan.highlighted ? "text-white/70" : "text-muted"}`}>
                {plan.period}
              </span>
            </p>
            <ul className="mt-6 flex-1 space-y-3 text-sm">
              {plan.features.map((feature) => (
                <li key={feature} className="flex gap-2">
                  <span className={plan.highlighted ? "text-white" : "text-accent"}>✓</span>
                  <span>{feature}</span>
                </li>
              ))}
              {plan.upcoming?.map((feature) => (
                <li key={feature} className={`flex gap-2 ${plan.highlighted ? "text-white/70" : "text-muted"}`}>
                  <span>…</span>
                  <span>{feature} — en préparation, pas encore disponible</span>
                </li>
              ))}
            </ul>
            {plan.id === "free" ? (
              <Link
                href="/inscription"
                className={`mt-8 inline-flex min-h-12 items-center justify-center rounded-full px-5 py-3 text-center text-sm font-semibold transition ${
                  plan.highlighted
                    ? "bg-white text-accent-deep hover:bg-sand"
                    : "bg-accent text-white hover:bg-accent-deep"
                }`}
              >
                Commencer gratuitement
              </Link>
            ) : checkoutPending ? (
              <p
                className={`mt-8 min-h-12 rounded-full px-5 py-3 text-center text-sm font-semibold ${
                  plan.highlighted ? "bg-white/15 text-white" : "bg-sand text-ink"
                }`}
              >
                Formule
              </p>
            ) : previewBeta ? (
              <p
                className={`mt-8 min-h-12 rounded-full px-5 py-3 text-center text-sm font-semibold ${
                  plan.highlighted ? "bg-white/15 text-white" : "bg-sand text-ink"
                }`}
              >
                Formule visible · aucun paiement
              </p>
            ) : (
              <button
                type="button"
                disabled={loadingPlan !== null}
                onClick={() => choosePaid(plan.id)}
                className={`mt-8 min-h-12 rounded-full px-5 py-3 text-sm font-semibold transition disabled:cursor-wait disabled:opacity-70 ${
                  plan.highlighted
                    ? "bg-white text-accent-deep hover:bg-sand"
                    : "bg-accent text-white hover:bg-accent-deep"
                }`}
              >
                {loadingPlan === plan.id ? "Préparation du paiement…" : "Choisir cette offre"}
              </button>
            )}
          </article>
        ))}
      </div>
      {error && (
        <p className="mt-5 text-center text-sm text-red-700" role="alert">
          {error}
        </p>
      )}
      <p className="mt-5 text-center text-sm text-muted">
        {checkoutPending
          ? "Les formules restent lisibles pour comprendre les quotas. Vidéo, Shopify et le Business Center restent indisponibles ou en développement."
          : previewBeta
            ? "Bêta Preview : aucun paiement n'est demandé. Les formules restent lisibles pour comprendre les quotas. Vidéo, Shopify et le Business Center restent indisponibles ou en développement."
            : "Les offres payantes ouvrent une page de paiement Stripe (mode test tant que le live n'est pas activé). Votre abonnement n'est mis à jour qu'après confirmation du paiement, pas au simple retour sur le site. Vidéo, Shopify et le pilotage Business restent « en préparation » jusqu'à activation réelle."}
      </p>
    </div>
  );
}
