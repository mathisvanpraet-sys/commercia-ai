import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { assertAccountDeleteAllowed } from "@/lib/org/account-delete-guard";
import { resolveMembershipForUser } from "@/lib/server/org";

export { assertAccountDeleteAllowed };

/** Portal / billing: only the org billing owner may open Stripe portal when in an org. */
export async function assertOrgBillingOwner(
  admin: SupabaseClient,
  userId: string,
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const resolved = await resolveMembershipForUser(admin, userId);
  if (!resolved.ok) {
    if ("none" in resolved && resolved.none) return { ok: true };
    return { ok: false, status: resolved.status, error: resolved.error };
  }
  const membership = resolved.membership;
  if (membership.billingUserId !== userId) {
    return {
      ok: false,
      status: 403,
      error:
        "Seul le propriétaire facturé de l'organisation peut gérer l'abonnement Stripe.",
    };
  }
  return { ok: true };
}

