import { planAllows, type PlanId } from "../billing/plan-access.ts";

export function assertBusinessPlan(plan: PlanId) {
  if (!planAllows(plan, "business")) {
    return {
      ok: false as const,
      status: 403,
      code: "business_plan_required" as const,
      error:
        "L'espace Business est réservé à l'offre Business. Établissements, équipe et campagnes partagées restent en développement.",
    };
  }
  return { ok: true as const };
}
