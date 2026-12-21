export type PlanId = "free" | "premium" | "pro" | "business";

/** Single source of truth for plan ranks and quotas (keep in sync with SQL). */
export const PLAN_RANK: Record<PlanId, number> = {
  free: 0,
  premium: 1,
  pro: 2,
  business: 3,
};

export const TEXT_QUOTAS: Record<PlanId, number> = {
  free: 5,
  premium: 80,
  pro: 300,
  business: 1000,
};

export const IMAGE_QUOTAS: Record<PlanId, number> = {
  free: 0,
  premium: 20,
  pro: 50,
  business: 150,
};

export const VIDEO_QUOTAS: Record<PlanId, number> = {
  free: 0,
  premium: 0,
  pro: 5,
  business: 20,
};

export type ToolKind = "text" | "image" | "video" | "integration";

export type ToolAccess = {
  slug: string;
  minPlan: PlanId;
  kind: ToolKind;
  /** False = preview/upsell only; API must not generate or consume quota. */
  operational: boolean;
};

/**
 * Access matrix for every tool slug (existing + V2 placeholders).
 * operational:false tools are gated for upsell but not billable/runnable yet.
 */
export const TOOL_ACCESS: Record<string, ToolAccess> = {
  instagram: { slug: "instagram", minPlan: "free", kind: "text", operational: true },
  facebook: { slug: "facebook", minPlan: "free", kind: "text", operational: true },
  publications: { slug: "publications", minPlan: "free", kind: "text", operational: true },
  descriptions: { slug: "descriptions", minPlan: "free", kind: "text", operational: true },
  promotions: { slug: "promotions", minPlan: "premium", kind: "text", operational: true },
  tiktok: { slug: "tiktok", minPlan: "premium", kind: "text", operational: true },
  visuels: { slug: "visuels", minPlan: "premium", kind: "image", operational: true },
  plv: { slug: "plv", minPlan: "premium", kind: "image", operational: true },
  avis: { slug: "avis", minPlan: "premium", kind: "text", operational: true },
  calendrier: { slug: "calendrier", minPlan: "pro", kind: "text", operational: true },
  assistant: { slug: "assistant", minPlan: "pro", kind: "text", operational: true },
  videos: { slug: "videos", minPlan: "pro", kind: "video", operational: false },
  shopify: { slug: "shopify", minPlan: "business", kind: "integration", operational: false },
};

export function planAllows(plan: PlanId, required: PlanId) {
  return PLAN_RANK[plan] >= PLAN_RANK[required];
}

export function getToolAccess(slug: string): ToolAccess | undefined {
  return TOOL_ACCESS[slug];
}

export function toolMinPlan(slug: string): PlanId | null {
  return TOOL_ACCESS[slug]?.minPlan ?? null;
}

export function isToolOperational(slug: string): boolean {
  return TOOL_ACCESS[slug]?.operational === true;
}

export type ToolCallDenial = "unknown" | "plan" | "not_operational";

/**
 * Optional runtime readiness override for gated integrations (server-side).
 * Client UI still uses static TOOL_ACCESS.operational / dedicated workspaces.
 */
export type RuntimeToolReadiness = {
  videos?: boolean;
  shopify?: boolean;
};

/** Server-side gate: plan + operational flag. Never charge non-operational tools. */
export function assertToolCallable(
  plan: PlanId,
  slug: string,
  runtime?: RuntimeToolReadiness,
): { ok: true; access: ToolAccess } | { ok: false; reason: ToolCallDenial; access?: ToolAccess } {
  const access = TOOL_ACCESS[slug];
  if (!access) return { ok: false, reason: "unknown" };
  if (!planAllows(plan, access.minPlan)) {
    return { ok: false, reason: "plan", access };
  }
  // Freeze stays on until TOOL_ACCESS.operational is flipped after a real, billed-safe path.
  // Runtime env/secrets must not silently unlock a tool the product still labels unavailable.
  if (!access.operational) {
    return { ok: false, reason: "not_operational", access };
  }
  let ready = true;
  if (slug === "videos" && runtime?.videos !== undefined) ready = runtime.videos;
  if (slug === "shopify" && runtime?.shopify !== undefined) ready = runtime.shopify;
  if (!ready) {
    return { ok: false, reason: "not_operational", access };
  }
  return { ok: true, access };
}

export function nextPlanId(required: PlanId): PlanId | null {
  if (required === "free") return null;
  return required;
}

export function mediaLimitsForPlan(plan: PlanId) {
  return {
    text: TEXT_QUOTAS[plan],
    images: IMAGE_QUOTAS[plan],
    videos: VIDEO_QUOTAS[plan],
  };
}

export function quotaSlice(used: number, limit: number) {
  const safeUsed = Math.max(0, used);
  const safeLimit = Math.max(0, limit);
  return {
    used: safeUsed,
    limit: safeLimit,
    remaining: Math.max(0, safeLimit - safeUsed),
  };
}
