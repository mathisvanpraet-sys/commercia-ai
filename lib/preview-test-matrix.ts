import { planAllows, type PlanId } from "./billing/plan-access.ts";
import { STUDIOS, studioUnlocked } from "./studios.ts";

export type MatrixCell = "allowed" | "locked" | "partial" | "unavailable";

export type PlanMatrixRow = {
  plan: PlanId;
  design: MatrixCell;
  plv: MatrixCell;
  campaigns: MatrixCell;
  video: MatrixCell;
  calendar: MatrixCell;
  business: MatrixCell;
  social: MatrixCell;
  intelligence: MatrixCell;
};

function studioCell(plan: PlanId, id: (typeof STUDIOS)[number]["id"]): MatrixCell {
  const studio = STUDIOS.find((item) => item.id === id)!;
  if (!studioUnlocked(plan, studio)) return "locked";
  if (studio.availability === "unavailable") return "unavailable";
  if (studio.availability === "partial") return "partial";
  return "allowed";
}

export function buildPlanTestMatrix(): PlanMatrixRow[] {
  return (["free", "premium", "pro", "business"] as PlanId[]).map((plan) => ({
    plan,
    design: studioCell(plan, "design"),
    plv: studioCell(plan, "plv"),
    campaigns: studioCell(plan, "campaigns"),
    video: studioCell(plan, "video"),
    calendar: studioCell(plan, "calendar"),
    business: studioCell(plan, "business"),
    social: studioCell(plan, "social"),
    intelligence: studioCell(plan, "intelligence"),
  }));
}

export function campaignSaveAllowed(plan: PlanId) {
  return planAllows(plan, "premium");
}

export function businessOrgRequiresServiceRole() {
  return true;
}
