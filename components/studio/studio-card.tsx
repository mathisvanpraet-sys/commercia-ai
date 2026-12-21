import Link from "next/link";
import { minPlanLabel, planAllows } from "@/lib/catalog";
import type { PlanId } from "@/lib/billing/plan-access";
import type { StudioDefinition } from "@/lib/studios";

export function StudioCard({
  studio,
  plan,
  isAdmin,
}: {
  studio: StudioDefinition;
  plan?: PlanId | null;
  isAdmin?: boolean;
}) {
  const knownPlan = Boolean(isAdmin) || Boolean(plan);
  const unlocked = Boolean(isAdmin) || (plan ? planAllows(plan, studio.minPlan) : true);
  const badge =
    studio.availability === "unavailable"
      ? "Indisponible"
      : !knownPlan
        ? minPlanLabel(studio.minPlan)
        : !unlocked
          ? `Verrouillé · ${minPlanLabel(studio.minPlan)}`
          : studio.availability === "partial"
            ? "Partiel"
            : minPlanLabel(studio.minPlan);

  return (
    <Link
      href={studio.href}
      className={`group surface-card surface-card-hover flex flex-col p-6 ${unlocked ? "" : "opacity-90"}`}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-electric via-accent to-accent-deep text-xs font-bold text-white">
          {studio.menu.slice(0, 2).toUpperCase()}
        </span>
        <span className="badge-glow rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-violet">
          {badge}
        </span>
      </div>
      <h3 className="mt-4 font-display text-2xl">{studio.title}</h3>
      <p className="mt-2 flex-1 text-sm leading-6 text-muted">{studio.summary}</p>
      <span className="mt-4 text-sm font-semibold text-electric transition group-hover:translate-x-1">
        {!knownPlan ? "Ouvrir le studio →" : unlocked ? "Ouvrir le studio →" : "Voir l'offre nécessaire →"}
      </span>
    </Link>
  );
}
