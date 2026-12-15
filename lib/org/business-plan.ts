import { planAllows, type PlanId } from "../billing/plan-access.ts";

export function assertBusinessPlan(plan: PlanId) {
  if (!planAllows(plan, "business")) {
    return {
      ok: false as const,
      status: 403,
      code: "business_plan_required" as const,
      error:
        "Les fonctionnalités multi-établissements, équipe et marketing avancé sont réservées à Business.",
    };
  }
  return { ok: true as const };
}
