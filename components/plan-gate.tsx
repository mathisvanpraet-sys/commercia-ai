"use client";

import Link from "next/link";
import { isToolOperational, type PlanId } from "@/lib/billing/plan-access";
import { minPlanLabel, planAllows, planName } from "@/lib/catalog";

type PlanGateProps = {
  plan: PlanId | null | undefined;
  required: PlanId;
  toolSlug?: string;
  isAdmin?: boolean;
  /** Server/runtime readiness override for gated integrations (videos/shopify). */
  runtimeReady?: boolean;
  children: React.ReactNode;
  preview?: React.ReactNode;
};

/**
 * Shows children when the plan allows the tool and it is operational.
 * Otherwise shows a locked preview + upgrade CTA (never a fake generation).
 */
export function PlanGate({
  plan,
  required,
  toolSlug,
  isAdmin,
  runtimeReady,
  children,
  preview,
}: PlanGateProps) {
  if (isAdmin) return <>{children}</>;

  const allowed = plan ? planAllows(plan, required) : false;
  const staticOps = toolSlug ? isToolOperational(toolSlug) : true;
  const operational = staticOps && (runtimeReady !== undefined ? runtimeReady : true);
  if (allowed && operational) return <>{children}</>;

  const target = minPlanLabel(required);
  const unavailable = allowed && !operational;
  const reason = !allowed
    ? `Inclus à partir de l'offre ${target}.`
    : toolSlug === "videos" || toolSlug === "shopify"
      ? "Indisponible pour le moment. Aucune action n'est facturée."
      : "Indisponible pour le moment — aucune génération n'est facturée tant que l'outil n'est pas opérationnel.";

  return (
    <div className="relative overflow-hidden rounded-[1.25rem] border border-line bg-card">
      <div className="pointer-events-none select-none blur-[2px] opacity-55" aria-hidden>
        {preview ?? children}
      </div>
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-canvas/80 px-6 py-8 text-center backdrop-blur-[1px]">
        <p className="text-sm font-semibold text-ink">{reason}</p>
        {plan && (
          <p className="text-xs text-muted">Offre actuelle : {planName(plan)}</p>
        )}
        {unavailable ? (
          <Link
            href="/aide"
            className="rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-accent-deep"
          >
            Voir l&apos;aide
          </Link>
        ) : (
          <Link
            href="/tarifs"
            className="rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-accent-deep"
          >
            Découvrir {target}
          </Link>
        )}
      </div>
    </div>
  );
}
