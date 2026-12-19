import Link from "next/link";
import { minPlanLabel } from "@/lib/catalog";
import type { StudioDefinition } from "@/lib/studios";

export function LockedStudio({ studio }: { studio: StudioDefinition }) {
  return (
    <section className="surface-card mx-auto max-w-3xl p-6 md:p-8">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-turquoise">
        {minPlanLabel(studio.minPlan)}
      </p>
      <h1 className="page-title mt-2 font-display">{studio.title}</h1>
      <p className="mt-3 text-sm leading-6 text-muted">{studio.summary}</p>
      <p className="mt-4 rounded-2xl border border-line bg-white/5 px-4 py-3 text-sm text-ink">
        Inclus à partir de l&apos;offre {minPlanLabel(studio.minPlan)}. Aucune génération n&apos;est
        lancée tant que l&apos;offre ne le permet pas.
      </p>
      <p className="mt-3 text-sm leading-6 text-muted">{studio.note}</p>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <Link href="/tarifs" className="btn-primary w-full sm:w-auto">
          Voir les formules
        </Link>
        <Link href="/dashboard" className="btn-secondary w-full sm:w-auto">
          Retour au tableau de bord
        </Link>
      </div>
    </section>
  );
}
