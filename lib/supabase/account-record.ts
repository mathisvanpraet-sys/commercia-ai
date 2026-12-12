import type { SupabaseClient, User } from "@supabase/supabase-js";
import type { Account } from "@/lib/account";
import { getPlan } from "@/lib/catalog";
import { ADMIN_TEST_LIMIT, isVerifiedAdmin } from "@/lib/server/admin";

function currentPeriod() {
  return new Date().toISOString().slice(0, 7);
}

function isPlan(value: unknown): value is Account["plan"] {
  return value === "free" || value === "premium" || value === "pro" || value === "business";
}

function isMode(value: unknown): value is Account["mode"] {
  return value === "demo" || value === "live";
}

function failure(error: { code?: string; message?: string }, fallback: string) {
  const message = error.message?.toLowerCase() ?? "";
  if (error.code === "PGRST202" || message.includes("could not find the function")) {
    return "Cette action n'est pas encore disponible sur la base.";
  }
  if (message.includes("unknown plan")) return "Offre inconnue.";
  if (message.includes("account not found")) return "Compte introuvable.";
  if (message.includes("authentication required")) return "Connectez-vous.";
  if (error.code === "42501") return "Cette action n'est pas autorisée.";
  return fallback;
}

export async function loadSupabaseAccount(
  supabase: SupabaseClient,
  user: User
): Promise<{ account: Account } | { error: string; status: number }> {
  const period = currentPeriod();
  const [profileResult, subscriptionResult, usageResult] = await Promise.all([
    supabase.from("profiles").select("name, shop_name, mode, role").eq("id", user.id).maybeSingle(),
    supabase.from("subscriptions").select("plan").eq("user_id", user.id).maybeSingle(),
    supabase
      .from("usage_months")
      .select("generation_count")
      .eq("user_id", user.id)
      .eq("period", period)
      .maybeSingle(),
  ]);
  const queryError = profileResult.error ?? subscriptionResult.error ?? usageResult.error;
  if (queryError) {
    return { error: failure(queryError, "Lecture du compte impossible."), status: 500 };
  }
  const profile = profileResult.data;
  const subscription = subscriptionResult.data;
  if (!profile || !subscription || !isPlan(subscription.plan) || !isMode(profile.mode)) {
    return { error: "Le profil Supabase est introuvable.", status: 404 };
  }

  const role = typeof profile.role === "string" ? profile.role : "member";
  const admin = isVerifiedAdmin(user.id, role);

  if (admin) {
    const adminUsage = await supabase
      .from("admin_test_usage")
      .select("generation_count")
      .eq("user_id", user.id)
      .eq("period", period)
      .maybeSingle();
    if (adminUsage.error) {
      // Table not migrated yet: still expose isAdmin, with empty test quota.
      const missing =
        adminUsage.error.code === "42P01" ||
        adminUsage.error.message?.toLowerCase().includes("does not exist");
      if (!missing) {
        return { error: failure(adminUsage.error, "Lecture du quota admin impossible."), status: 500 };
      }
    }
    const used = adminUsage.data?.generation_count ?? 0;
    const limit = ADMIN_TEST_LIMIT;
    return {
      account: {
        name: profile.name,
        email: user.email ?? "",
        shopName: profile.shop_name,
        plan: subscription.plan,
        mode: profile.mode,
        used,
        limit,
        remaining: Math.max(0, limit - used),
        emailVerified: Boolean(user.email_confirmed_at),
        isAdmin: true,
      },
    };
  }

  const limit = getPlan(subscription.plan).generations;
  const used = usageResult.data?.generation_count ?? 0;
  return {
    account: {
      name: profile.name,
      email: user.email ?? "",
      shopName: profile.shop_name,
      plan: subscription.plan,
      mode: profile.mode,
      used,
      limit,
      remaining: Math.max(0, limit - used),
      emailVerified: Boolean(user.email_confirmed_at),
      isAdmin: false,
    },
  };
}

export async function updateSupabaseProfile(
  supabase: SupabaseClient,
  user: User,
  patch: { name?: string; shopName?: string; mode?: Account["mode"] }
) {
  const row: { name?: string; shop_name?: string; mode?: Account["mode"] } = {};
  if (patch.name !== undefined) row.name = patch.name;
  if (patch.shopName !== undefined) row.shop_name = patch.shopName;
  if (patch.mode !== undefined) row.mode = patch.mode;
  // role is intentionally omitted — members cannot self-promote.
  if (Object.keys(row).length > 0) {
    const { error } = await supabase.from("profiles").update(row).eq("id", user.id);
    if (error) return { error: failure(error, "Enregistrement impossible."), status: 400 };
  }
  return loadSupabaseAccount(supabase, user);
}
