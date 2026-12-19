import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { resolveMembershipForUser } from "@/lib/server/org";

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

/**
 * Account delete: refuse when this user is billing owner of an org that still has
 * other members (would orphan collaborators / shared quotas).
 */
export async function assertAccountDeleteAllowed(
  admin: SupabaseClient,
  userId: string,
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const { data: ownedOrgs } = await admin
    .from("organizations")
    .select("id, name")
    .eq("billing_user_id", userId);

  for (const org of ownedOrgs ?? []) {
    const { count } = await admin
      .from("organization_members")
      .select("user_id", { count: "exact", head: true })
      .eq("organization_id", org.id);
    if ((count ?? 0) > 1) {
      return {
        ok: false,
        status: 409,
        error:
          "Impossible de supprimer ce compte : retirez d'abord les collaborateurs de votre organisation Business (Équipe).",
      };
    }
  }

  // Collaborator leaving: drop membership rows (best-effort before Auth delete).
  await admin.from("organization_members").delete().eq("user_id", userId);

  return { ok: true };
}
