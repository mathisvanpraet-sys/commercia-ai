import type { SupabaseClient } from "@supabase/supabase-js";
import { createStripeClient } from "@/lib/billing/stripe-server";
import { CREATION_IMAGES_BUCKET } from "@/lib/media/image-storage";

export { ACCOUNT_DELETE_PHRASE } from "./account-deletion-phrase";

/**
 * Privacy deletion for a Supabase Auth user.
 * - Removes creations rows (user-owned).
 * - Best-effort purge of storage objects under userId/.
 * - Cancels an open Stripe TEST subscription when present (fail closed).
 * - Anonymizes profile; resets subscription plan/status (keeps stripe_customer_id).
 * - Deletes the Auth user last (cascades remaining FKs).
 * Does NOT delete stripe_events (financial audit trail).
 */
export async function deleteSupabaseAccountData(input: {
  admin: SupabaseClient;
  userId: string;
}) {
  const notes: string[] = [];

  const { error: creationsError } = await input.admin
    .from("creations")
    .delete()
    .eq("user_id", input.userId);
  if (creationsError) {
    return { ok: false as const, error: "Impossible de supprimer l'historique des créations.", notes };
  }
  notes.push("creations_deleted");

  try {
    const listed = await input.admin.storage.from(CREATION_IMAGES_BUCKET).list(input.userId, {
      limit: 100,
    });
    if (!listed.error && listed.data?.length) {
      const paths = listed.data
        .map((item) => (item.name ? `${input.userId}/${item.name}` : ""))
        .filter(Boolean);
      if (paths.length) {
        await input.admin.storage.from(CREATION_IMAGES_BUCKET).remove(paths);
        notes.push(`storage_objects_removed:${paths.length}`);
      }
    }
    const nested = await input.admin.storage.from(CREATION_IMAGES_BUCKET).list(`${input.userId}/plv-bg`, {
      limit: 100,
    });
    if (!nested.error && nested.data?.length) {
      const paths = nested.data
        .map((item) => (item.name ? `${input.userId}/plv-bg/${item.name}` : ""))
        .filter(Boolean);
      if (paths.length) {
        await input.admin.storage.from(CREATION_IMAGES_BUCKET).remove(paths);
        notes.push(`plv_bg_removed:${paths.length}`);
      }
    }
  } catch {
    notes.push("storage_purge_skipped");
  }

  const { error: profileError } = await input.admin
    .from("profiles")
    .update({
      name: "Compte supprimé",
      shop_name: "",
      mode: "demo",
    })
    .eq("id", input.userId);
  if (profileError) {
    return { ok: false as const, error: "Impossible d'anonymiser le profil avant suppression.", notes };
  }
  notes.push("profile_anonymized");

  const { data: billingRow } = await input.admin
    .from("subscriptions")
    .select("stripe_subscription_id")
    .eq("user_id", input.userId)
    .maybeSingle();
  const stripeSubscriptionId =
    typeof billingRow?.stripe_subscription_id === "string"
      ? billingRow.stripe_subscription_id.trim()
      : "";
  if (stripeSubscriptionId) {
    const stripe = createStripeClient();
    if (!stripe) {
      return {
        ok: false as const,
        error: "Impossible d'annuler l'abonnement Stripe avant suppression. Réessayez.",
        notes,
      };
    }
    try {
      await stripe.subscriptions.cancel(stripeSubscriptionId);
      notes.push("stripe_subscription_canceled");
    } catch (cause) {
      const code =
        cause && typeof cause === "object" && "code" in cause
          ? String((cause as { code?: string }).code ?? "")
          : "";
      if (code !== "resource_missing") {
        return {
          ok: false as const,
          error: "L'abonnement Stripe n'a pas pu être annulé. Le compte n'a pas été supprimé.",
          notes,
        };
      }
      notes.push("stripe_subscription_already_missing");
    }
  }

  // Keep stripe_customer_id for reconciliation; clear grace / paid plan.
  const { error: subError } = await input.admin
    .from("subscriptions")
    .update({
      plan: "free",
      stripe_status: "canceled",
      stripe_grace_expires_at: null,
    })
    .eq("user_id", input.userId);
  if (subError) {
    return { ok: false as const, error: "Impossible de réinitialiser l'abonnement avant suppression.", notes };
  }
  notes.push("subscription_reset");

  const { error: authError } = await input.admin.auth.admin.deleteUser(input.userId);
  if (authError) {
    return {
      ok: false as const,
      error: "Les données ont été nettoyées, mais la suppression Auth a échoué. Contactez le support.",
      notes,
    };
  }
  notes.push("auth_user_deleted");

  return { ok: true as const, notes };
}
