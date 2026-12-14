/**
 * Read-only Supabase env audit for Preview/Production deploys.
 * Compares hosts only — never returns or logs keys or secret values.
 */
import {
  KNOWN_PREVIEW_SUPABASE_HOST,
  KNOWN_PROD_SUPABASE_HOST,
  hostFromUrl,
} from "./preview-safety.ts";
import {
  detectDeployEnv,
  resolveAdminSupabaseUrl,
  type VercelDeployEnv,
} from "./supabase-admin-resolve.ts";

export type SupabaseEnvAudit = {
  deployEnv: VercelDeployEnv;
  nextPublicPresent: boolean;
  supabaseUrlPresent: boolean;
  serviceRolePresent: boolean;
  anonKeyPresent: boolean;
  nextPublicHost: string | null;
  supabaseUrlHost: string | null;
  /** Host the admin client is allowed to use (null if blocked). */
  adminResolvedHost: string | null;
  adminClientAllowed: boolean;
  adminBlockedReason: string | null;
  hostsMatch: boolean | null;
  nextPublicIsPreview: boolean;
  nextPublicIsProd: boolean;
  supabaseUrlIsPreview: boolean | null;
  supabaseUrlIsProd: boolean | null;
  adminWouldUsePreview: boolean;
  adminWouldUseProd: boolean;
  adminSource: "SUPABASE_URL" | "NEXT_PUBLIC_SUPABASE_URL" | "missing";
  risk:
    | "ok"
    | "ok_fallback_public"
    | "hosts_mismatch"
    | "admin_blocked"
    | "server_points_prod"
    | "public_points_prod"
    | "incomplete";
  notes: string[];
  expectedPreviewHost: typeof KNOWN_PREVIEW_SUPABASE_HOST;
  expectedProdHost: typeof KNOWN_PROD_SUPABASE_HOST;
};

function classifyHost(host: string | null): {
  isPreview: boolean;
  isProd: boolean;
} {
  if (!host) return { isPreview: false, isProd: false };
  return {
    isPreview: host === KNOWN_PREVIEW_SUPABASE_HOST,
    isProd: host === KNOWN_PROD_SUPABASE_HOST,
  };
}

/**
 * Audit process.env without exposing secret values.
 * Safe to return from a server diagnostic endpoint.
 */
export function auditSupabaseEnv(
  env: Record<string, string | undefined> = process.env,
): SupabaseEnvAudit {
  const deployEnv = detectDeployEnv(env);
  const nextPublicRaw = env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
  const supabaseUrlRaw = env.SUPABASE_URL?.trim() || "";
  const serviceRole = env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";
  const anonKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || "";

  const nextPublicHost = hostFromUrl(nextPublicRaw);
  const supabaseUrlHost = hostFromUrl(supabaseUrlRaw);

  const nextPublicPresent = Boolean(nextPublicHost);
  const supabaseUrlPresent = Boolean(supabaseUrlHost);
  const serviceRolePresent = serviceRole.length >= 20;
  const anonKeyPresent = anonKey.length >= 20;

  const resolution = resolveAdminSupabaseUrl(env);
  const hostsMatch =
    nextPublicPresent && supabaseUrlPresent ? nextPublicHost === supabaseUrlHost : null;

  const nextClass = classifyHost(nextPublicHost);
  const serverClass = classifyHost(supabaseUrlHost);
  const adminHost = resolution.ok ? resolution.host : null;
  const adminClass = classifyHost(adminHost);

  const notes: string[] = [];
  let risk: SupabaseEnvAudit["risk"] = "ok";

  if (!nextPublicPresent || !anonKeyPresent || !serviceRolePresent) {
    risk = "incomplete";
    if (!nextPublicPresent) notes.push("NEXT_PUBLIC_SUPABASE_URL manquant ou invalide.");
    if (!anonKeyPresent) notes.push("NEXT_PUBLIC_SUPABASE_ANON_KEY manquant ou trop court.");
    if (!serviceRolePresent) notes.push("SUPABASE_SERVICE_ROLE_KEY manquant ou trop court.");
  }

  if (nextClass.isProd && deployEnv === "preview") {
    risk = "public_points_prod";
    notes.push("NEXT_PUBLIC_SUPABASE_URL pointe vers Production sur un déploiement Preview.");
  }

  if (supabaseUrlPresent && serverClass.isProd && deployEnv === "preview") {
    risk = "server_points_prod";
    notes.push("SUPABASE_URL pointe vers Production sur un déploiement Preview.");
  }

  if (hostsMatch === false) {
    risk = "hosts_mismatch";
    notes.push("Hôtes SUPABASE_URL et NEXT_PUBLIC_SUPABASE_URL différents — client admin bloqué.");
  }

  if (!resolution.ok) {
    if (risk === "ok") risk = "admin_blocked";
    notes.push(`Client admin refusé (${resolution.reason}).`);
  } else if (resolution.source === "NEXT_PUBLIC_SUPABASE_URL") {
    if (risk === "ok") risk = "ok_fallback_public";
    notes.push("SUPABASE_URL absent : fallback NEXT_PUBLIC autorisé (hôte sûr pour cet environnement).");
  }

  if (resolution.ok && adminClass.isPreview) {
    notes.push(`Client admin autorisé sur Preview (${KNOWN_PREVIEW_SUPABASE_HOST}).`);
  } else if (resolution.ok && adminClass.isProd) {
    notes.push(`Client admin autorisé sur Production (${KNOWN_PROD_SUPABASE_HOST}).`);
  } else if (resolution.ok && adminHost) {
    notes.push(`Client admin autorisé sur hôte: ${adminHost}.`);
  }

  return {
    deployEnv,
    nextPublicPresent,
    supabaseUrlPresent,
    serviceRolePresent,
    anonKeyPresent,
    nextPublicHost,
    supabaseUrlHost,
    adminResolvedHost: adminHost,
    adminClientAllowed: resolution.ok,
    adminBlockedReason: resolution.ok ? null : resolution.reason,
    hostsMatch,
    nextPublicIsPreview: nextClass.isPreview,
    nextPublicIsProd: nextClass.isProd,
    supabaseUrlIsPreview: supabaseUrlPresent ? serverClass.isPreview : null,
    supabaseUrlIsProd: supabaseUrlPresent ? serverClass.isProd : null,
    adminWouldUsePreview: adminClass.isPreview,
    adminWouldUseProd: adminClass.isProd,
    adminSource: resolution.source,
    risk,
    notes,
    expectedPreviewHost: KNOWN_PREVIEW_SUPABASE_HOST,
    expectedProdHost: KNOWN_PROD_SUPABASE_HOST,
  };
}
