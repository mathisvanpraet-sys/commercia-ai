import type { SupabaseClient, User } from "@supabase/supabase-js";
import type { Account, AccountBilling, AccountQuotas } from "@/lib/account";
import {
  billingPaymentIssue,
  effectivePlan,
} from "@/lib/billing/entitlements";
import { mediaLimitsForPlan, quotaSlice } from "@/lib/billing/plan-access";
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

function buildBilling(subscription: {
  stripe_status?: string | null;
  stripe_grace_expires_at?: string | null;
  stripe_customer_id?: string | null;
  plan: Account["plan"];
}): AccountBilling {
  const stripeStatus =
    typeof subscription.stripe_status === "string" ? subscription.stripe_status : null;
  const graceExpiresAt =
    typeof subscription.stripe_grace_expires_at === "string"
      ? subscription.stripe_grace_expires_at
      : null;
  const hasCustomer =
    typeof subscription.stripe_customer_id === "string" &&
    subscription.stripe_customer_id.trim().length > 0;
  return {
    stripeStatus,
    graceExpiresAt,
    paymentIssue: billingPaymentIssue({
      plan: subscription.plan,
      stripeStatus,
      graceExpiresAt,
    }),
    hasCustomer,
  };
}

function buildQuotas(
  plan: Account["plan"],
  textUsed: number,
  imageUsed: number,
  videoUsed: number,
): AccountQuotas {
  const limits = mediaLimitsForPlan(plan);
  return {
    text: quotaSlice(textUsed, limits.text),
    images: quotaSlice(imageUsed, limits.images),
    videos: quotaSlice(videoUsed, limits.videos),
  };
}

export async function loadSupabaseAccount(
  supabase: SupabaseClient,
  user: User
): Promise<{ account: Account } | { error: string; status: number }> {
  const period = currentPeriod();
  const [profileResult, subscriptionResult, usageResult, mediaResult] = await Promise.all([
    supabase.from("profiles").select("name, shop_name, mode, role").eq("id", user.id).maybeSingle(),
    supabase
      .from("subscriptions")
      .select("plan, stripe_status, stripe_grace_expires_at, stripe_customer_id")
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("usage_months")
      .select("generation_count")
      .eq("user_id", user.id)
      .eq("period", period)
      .maybeSingle(),
    supabase
      .from("usage_media_months")
      .select("image_count, video_count")
      .eq("user_id", user.id)
      .eq("period", period)
      .maybeSingle(),
  ]);
  const mediaMissing =
    mediaResult.error &&
    (mediaResult.error.code === "42P01" ||
      mediaResult.error.code === "PGRST205" ||
      mediaResult.error.message?.toLowerCase().includes("does not exist") ||
      mediaResult.error.message?.toLowerCase().includes("could not find the table"));
  const queryError =
    profileResult.error ??
    subscriptionResult.error ??
    usageResult.error ??
    (mediaMissing ? null : mediaResult.error);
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
  const billing = buildBilling(subscription);
  const plan = effectivePlan({
    plan: subscription.plan,
    stripeStatus: billing.stripeStatus,
    graceExpiresAt: billing.graceExpiresAt,
  });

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
    const imageUsed = mediaMissing ? 0 : (mediaResult.data?.image_count ?? 0);
    const videoUsed = mediaMissing ? 0 : (mediaResult.data?.video_count ?? 0);
    return {
      account: {
        name: profile.name,
        email: user.email ?? "",
        shopName: profile.shop_name,
        plan,
        mode: profile.mode,
        used,
        limit,
        remaining: Math.max(0, limit - used),
        emailVerified: Boolean(user.email_confirmed_at),
        isAdmin: true,
        billing,
        quotas: {
          text: quotaSlice(used, limit),
          images: quotaSlice(imageUsed, mediaLimitsForPlan(plan).images),
          videos: quotaSlice(videoUsed, mediaLimitsForPlan(plan).videos),
        },
      },
    };
  }

  const limit = getPlan(plan).generations;
  const used = usageResult.data?.generation_count ?? 0;
  const imageUsed = mediaMissing ? 0 : (mediaResult.data?.image_count ?? 0);
  const videoUsed = mediaMissing ? 0 : (mediaResult.data?.video_count ?? 0);
  return {
    account: {
      name: profile.name,
      email: user.email ?? "",
      shopName: profile.shop_name,
      plan,
      mode: profile.mode,
      used,
      limit,
      remaining: Math.max(0, limit - used),
      emailVerified: Boolean(user.email_confirmed_at),
      isAdmin: false,
      billing,
      quotas: buildQuotas(plan, used, imageUsed, videoUsed),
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
