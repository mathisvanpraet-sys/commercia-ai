/**
 * Isolated local Preview runtime using only public Preview variables.
 * Never loads Production hosts. Never returns secret values in diagnostics.
 */
import { KNOWN_PREVIEW_SUPABASE_HOST, KNOWN_PROD_SUPABASE_HOST, hostFromUrl } from "./preview-safety.ts";

export const PREVIEW_PUBLIC_ENV_FILE = ".env.preview.pulled";
export const PREVIEW_PUBLIC_LOCAL_PORT = 3025;

export type PublicPreviewEnv = {
  NEXT_PUBLIC_SUPABASE_URL: string;
  NEXT_PUBLIC_SUPABASE_ANON_KEY: string;
};

export type IsolatedPreviewEnvResult =
  | { ok: true; env: PublicPreviewEnv; host: string }
  | { ok: false; reason: string };

function parseEnvFile(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const index = trimmed.indexOf("=");
    if (index < 0) continue;
    let value = trimmed.slice(index + 1);
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    out[trimmed.slice(0, index)] = value;
  }
  return out;
}

export function extractPublicPreviewEnv(rawFile: string): IsolatedPreviewEnvResult {
  const parsed = parseEnvFile(rawFile);
  const url = (parsed.NEXT_PUBLIC_SUPABASE_URL || "").trim().replace(/\/$/, "");
  const anon = (parsed.NEXT_PUBLIC_SUPABASE_ANON_KEY || "").trim();
  const host = hostFromUrl(url);
  if (!url || !anon) return { ok: false, reason: "missing_public_preview_vars" };
  if (host === KNOWN_PROD_SUPABASE_HOST) return { ok: false, reason: "refusing_production_host" };
  if (host !== KNOWN_PREVIEW_SUPABASE_HOST) return { ok: false, reason: "unexpected_host" };
  if (anon.length < 20) return { ok: false, reason: "anon_key_too_short" };
  if (/SENSITIVE|REDACTED|\*\*\*/i.test(anon)) return { ok: false, reason: "anon_key_redacted" };
  return {
    ok: true,
    host,
    env: {
      NEXT_PUBLIC_SUPABASE_URL: url,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: anon,
    },
  };
}

/** Process env for an isolated Next server. Production secrets are blanked. */
export function isolatedPreviewProcessEnv(
  publicEnv: PublicPreviewEnv,
  baseUrl: string,
): Record<string, string> {
  return {
    NEXT_PUBLIC_SUPABASE_URL: publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_SITE_URL: baseUrl,
    SUPABASE_URL: publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: "",
    OPENAI_API_KEY: "",
    VIDEO_OPENAI_API_KEY: "",
    STRIPE_SECRET_KEY: "",
    STRIPE_WEBHOOK_SECRET: "",
    STRIPE_MODE: "",
    CRON_SECRET: "",
    RESEND_API_KEY: "",
    ADMIN_USER_IDS: "",
    AI_TEST_MODE: "strict",
    VIDEO_LIVE_ENABLED: "",
    VIDEO_JOB_OWNER_SECRET: "",
    SHOPIFY_LIVE_WRITE: "",
    SHOPIFY_PUBLISH_ENABLED: "",
    SHOPIFY_CLIENT_ID: "",
    SHOPIFY_CLIENT_SECRET: "",
    SHOPIFY_TOKEN_ENCRYPTION_KEY: "",
    AUTH_RECOVERY_SENDS_ENABLED: "",
    DATABASE_URL: "",
    SUPABASE_ACCESS_TOKEN: "",
    ORG_ACTIVE_BILLING_RPC: "",
  };
}

export function isolatedPreviewDiagnostic(input: {
  host: string | null;
  hasAnon: boolean;
  hasServiceRole: boolean;
  hasOpenAi: boolean;
}) {
  return {
    host: input.host,
    previewHost: input.host === KNOWN_PREVIEW_SUPABASE_HOST,
    productionHost: input.host === KNOWN_PROD_SUPABASE_HOST,
    publicAnonPresent: input.hasAnon,
    serviceRolePresent: input.hasServiceRole,
    openaiPresent: input.hasOpenAi,
  };
}
