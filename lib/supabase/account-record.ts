import type { SupabaseClient, User } from "@supabase/supabase-js";
import type { Account, AccountBilling, AccountOrganization, AccountQuotas } from "@/lib/account";
import {
  billingPaymentIssue,
  effectivePlan,
} from "@/lib/billing/entitlements";
import { mediaLimitsForPlan, quotaSlice } from "@/lib/billing/plan-access";
import { getPlan } from "@/lib/catalog";
import { ADMIN_TEST_LIMIT, isVerifiedAdmin } from "@/lib/server/admin";
import { listMembershipsForUser, resolveMembershipForUser } from "@/lib/server/org";
import { createSupabaseAdminClient } from "@/lib/server/supabase-admin";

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

  let effective = {
    plan,
    billing,
    used: usageResult.data?.generation_count ?? 0,
    imageUsed: mediaMissing ? 0 : (mediaResult.data?.image_count ?? 0),
    videoUsed: mediaMissing ? 0 : (mediaResult.data?.video_count ?? 0),
    organization: undefined as AccountOrganization | undefined,
  };

  // Shared org quotas: collaborators inherit the billing owner's plan + usage pool.
  const orgOverlay = await loadSharedOrgBilling(user.id, period);
  if (orgOverlay.kind === "unreadable") {
    return { error: orgOverlay.error, status: 503 };
  }
  if (orgOverlay.kind === "org") {
    const selfBilling = orgOverlay.organization.billingUserId === user.id;
    // When the caller is the billing owner, prefer user-scoped usage reads
    // (authenticated RLS). Admin/service_role may lack usage_months GRANTs
    // and would otherwise overwrite a real count with 0.
    effective = {
      plan: orgOverlay.plan,
      billing: orgOverlay.billing,
      used: selfBilling
        ? (usageResult.data?.generation_count ?? orgOverlay.used)
        : orgOverlay.used,
      imageUsed: selfBilling
        ? mediaMissing
          ? 0
          : (mediaResult.data?.image_count ?? orgOverlay.imageUsed)
        : orgOverlay.imageUsed,
      videoUsed: selfBilling
        ? mediaMissing
          ? 0
          : (mediaResult.data?.video_count ?? orgOverlay.videoUsed)
        : orgOverlay.videoUsed,
      organization: orgOverlay.organization,
    };
  }

  const limit = getPlan(effective.plan).generations;
  const blocked = orgOverlay.kind === "blocked";
  const used = blocked ? limit : effective.used;
  const imageUsed = blocked ? mediaLimitsForPlan(effective.plan).images : effective.imageUsed;
  const videoUsed = blocked ? mediaLimitsForPlan(effective.plan).videos : effective.videoUsed;
  return {
    account: {
      name: profile.name,
      email: user.email ?? "",
      shopName: profile.shop_name,
      plan: effective.plan,
      mode: profile.mode,
      used,
      limit,
      remaining: blocked ? 0 : Math.max(0, limit - effective.used),
      emailVerified: Boolean(user.email_confirmed_at),
      isAdmin: false,
      billing: effective.billing,
      quotas: buildQuotas(effective.plan, used, imageUsed, videoUsed),
      organization: blocked ? undefined : effective.organization,
      orgBillingBlock: blocked
        ? { status: orgOverlay.status, error: orgOverlay.error, code: orgOverlay.code }
        : undefined,
    },
  };
}

async function loadSharedOrgBilling(userId: string, period: string) {
  const admin = createSupabaseAdminClient();
  if (!admin) return { kind: "personal" as const };

  const listed = await listMembershipsForUser(admin, userId);
  if (!listed.ok) {
    return { kind: "unreadable" as const, error: listed.error };
  }
  if (listed.memberships.length === 0) return { kind: "personal" as const };

  const resolved = await resolveMembershipForUser(admin, userId);
  if (!resolved.ok) {
    if ("none" in resolved && resolved.none) return { kind: "personal" as const };
    return {
      kind: "blocked" as const,
      status: resolved.status,
      error: resolved.error,
      code: "code" in resolved ? resolved.code : undefined,
    };
  }

  const billingUserId = resolved.membership.billingUserId;
  if (!billingUserId) {
    return {
      kind: "blocked" as const,
      status: 404,
      error: "Cette organisation est inaccessible.",
      code: "organization_inaccessible",
    };
  }
  const org = { id: resolved.membership.organizationId };
  const [subscriptionResult, usageResult, mediaResult] = await Promise.all([
    admin
      .from("subscriptions")
      .select("plan, stripe_status, stripe_grace_expires_at, stripe_customer_id")
      .eq("user_id", billingUserId)
      .maybeSingle(),
    admin
      .from("usage_months")
      .select("generation_count")
      .eq("user_id", billingUserId)
      .eq("period", period)
      .maybeSingle(),
    admin
      .from("usage_media_months")
      .select("image_count, video_count")
      .eq("user_id", billingUserId)
      .eq("period", period)
      .maybeSingle(),
  ]);

  if (subscriptionResult.error) {
    console.error(
      JSON.stringify({
        scope: "supabase.account",
        event: "org_billing_subscription_read_failed",
        code: subscriptionResult.error.code ?? null,
      }),
    );
    return { kind: "unreadable" as const, error: "Lecture du compte organisation impossible." };
  }

  const subscription = subscriptionResult.data;
  if (!subscription || !isPlan(subscription.plan)) {
    return {
      kind: "blocked" as const,
      status: 404,
      error: "Cette organisation est inaccessible.",
      code: "organization_inaccessible",
    };
  }

  // Do not coerce privilege failures to used=0 — that hides shared Business consumption.
  if (usageResult.error) {
    console.error(
      JSON.stringify({
        scope: "supabase.account",
        event: "org_billing_usage_read_failed",
        code: usageResult.error.code ?? null,
      }),
    );
    return { kind: "unreadable" as const, error: "Lecture du quota organisation impossible." };
  }

  const mediaMissing =
    mediaResult.error &&
    (mediaResult.error.code === "42P01" ||
      mediaResult.error.code === "PGRST205" ||
      mediaResult.error.message?.toLowerCase().includes("does not exist") ||
      mediaResult.error.message?.toLowerCase().includes("could not find the table"));
  if (mediaResult.error && !mediaMissing) {
    console.error(
      JSON.stringify({
        scope: "supabase.account",
        event: "org_billing_media_usage_read_failed",
        code: mediaResult.error.code ?? null,
      }),
    );
    return { kind: "unreadable" as const, error: "Lecture du quota média organisation impossible." };
  }

  const billing = buildBilling(subscription);
  const plan = effectivePlan({
    plan: subscription.plan,
    stripeStatus: billing.stripeStatus,
    graceExpiresAt: billing.graceExpiresAt,
  });

  return {
    kind: "org" as const,
    plan,
    billing,
    used: usageResult.data?.generation_count ?? 0,
    imageUsed: mediaMissing ? 0 : (mediaResult.data?.image_count ?? 0),
    videoUsed: mediaMissing ? 0 : (mediaResult.data?.video_count ?? 0),
    organization: {
      id: org.id as string,
      role: resolved.membership.role,
      billingUserId,
      sharedQuotas: true as const,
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
