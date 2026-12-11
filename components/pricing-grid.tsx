"use client";

import { useRouter } from "next/navigation";
import { plans, type PlanId } from "@/lib/catalog";
import { fetchAccount } from "@/lib/account";

export function PricingGrid() {
  const router = useRouter();

  async function choose(_plan: PlanId) {
    const account = await fetchAccount();
    if (!account) {
      router.push("/inscription");
      return;
    }
    router.push("/dashboard");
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
                  Le plus choisi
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
            <button
              type="button"
              onClick={() => choose(plan.id)}
              className={`mt-8 rounded-full px-5 py-3 text-sm font-semibold transition ${
                plan.highlighted
                  ? "bg-white text-accent-deep hover:bg-sand"
                  : "bg-accent text-white hover:bg-accent-deep"
              }`}
            >
              {plan.id === "free" ? "Commencer gratuitement" : "Créer un compte"}
            </button>
          </article>
        ))}
      </div>
      <p className="mt-5 text-center text-sm text-muted">
        Aucun paiement n&apos;est encaissé. L&apos;offre du compte est attribuée par l&apos;administrateur.
      </p>
    </div>
  );
}
