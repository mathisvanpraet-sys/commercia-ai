import type { SupabaseClient, User } from "@supabase/supabase-js";
import type { Account } from "@/lib/account";
import { createSupabaseAdminClient } from "@/lib/server/supabase-admin";
import { loadSupabaseAccount } from "@/lib/supabase/account-record";

function displayName(user: User) {
  const metadataName = user.user_metadata?.name;
  if (typeof metadataName === "string" && metadataName.trim().length >= 2) {
    return metadataName.trim().slice(0, 80);
  }
  return (user.email?.split("@")[0] || "Compte").slice(0, 80);
}

/**
 * Charge le compte Supabase. Si le profil/abonnement manque (trigger absent),
 * recrée uniquement les lignes manquantes en Free — sans toucher un plan existant.
 */
export async function ensureSupabaseAccount(
  supabase: SupabaseClient,
  user: User
): Promise<{ account: Account } | { error: string; status: number }> {
  const loaded = await loadSupabaseAccount(supabase, user);
  if ("account" in loaded) return loaded;
  if (loaded.status !== 404) return loaded;

  const admin = createSupabaseAdminClient();
  if (admin) {
    const [{ data: profile }, { data: subscription }] = await Promise.all([
      admin.from("profiles").select("id").eq("id", user.id).maybeSingle(),
      admin.from("subscriptions").select("user_id, plan").eq("user_id", user.id).maybeSingle(),
    ]);

    if (!profile) {
      const { error } = await admin.from("profiles").insert({
        id: user.id,
        name: displayName(user),
        shop_name: "",
        mode: "demo",
        role: "member",
      });
      if (error && error.code !== "23505") {
        return { error: "Le profil n'a pas pu être préparé.", status: 500 };
      }
    }

    if (!subscription) {
      const { error } = await admin.from("subscriptions").insert({
        user_id: user.id,
        plan: "free",
        source: "test",
      });
      if (error && error.code !== "23505") {
        return { error: "L'abonnement n'a pas pu être préparé.", status: 500 };
      }
    }

    const again = await loadSupabaseAccount(supabase, user);
    if ("account" in again) return again;
    if (again.status !== 404) return again;
  }

  // Sans profil lisible, on n'invente pas un compte « connecté ».
  return {
    error:
      "Votre session Auth existe, mais le profil Commercia est introuvable. Vérifiez la base Supabase (trigger handle_new_user) ou SUPABASE_SERVICE_ROLE_KEY.",
    status: 503,
  };
}
