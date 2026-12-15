import "server-only";
import { assertToolCallable, type PlanId } from "@/lib/billing/plan-access";
import { isShopifyAppConfigured } from "@/lib/integrations/shopify-config";
import { SHOPIFY_INTEGRATION } from "@/lib/integrations/upcoming";
import { NextResponse } from "next/server";

/**
 * Enforce Shopify tool plan + operational readiness (runtime when app env is set).
 * Admins bypass. Status/readiness probes should not call this.
 */
export function gateShopifyToolCall(input: {
  plan: PlanId;
  isAdmin?: boolean;
}): NextResponse | null {
  if (input.isAdmin) return null;
  const gate = assertToolCallable(input.plan, "shopify", {
    shopify: isShopifyAppConfigured(),
  });
  if (gate.ok) return null;
  return NextResponse.json(
    {
      error:
        gate.reason === "plan"
          ? "Shopify est réservé à l'offre Business."
          : "Shopify n'est pas opérationnel sur ce déploiement (app / secrets manquants).",
      readiness: SHOPIFY_INTEGRATION,
    },
    { status: gate.reason === "plan" ? 403 : 503 },
  );
}
