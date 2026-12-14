/**
 * Fail-closed resolution of the Supabase admin (service-role) project URL.
 * Never returns secrets. Host comparison only.
 */
import {
  KNOWN_PREVIEW_SUPABASE_HOST,
  KNOWN_PROD_SUPABASE_HOST,
  hostFromUrl,
} from "./preview-safety.ts";
import { isValidSupabaseHttpsUrl } from "../supabase/config.ts";

export type VercelDeployEnv = "preview" | "production" | "development" | "unknown";

export type AdminUrlResolution =
  | {
      ok: true;
      url: string;
      host: string;
      source: "SUPABASE_URL" | "NEXT_PUBLIC_SUPABASE_URL";
      deployEnv: VercelDeployEnv;
    }
  | {
      ok: false;
      url: null;
      host: null;
      source: "SUPABASE_URL" | "NEXT_PUBLIC_SUPABASE_URL" | "missing";
      deployEnv: VercelDeployEnv;
      reason:
        | "missing_url"
        | "malformed_url"
        | "hosts_mismatch"
        | "preview_requires_preview_host"
        | "production_requires_prod_host"
        | "fallback_not_safe";
    };

export function detectDeployEnv(
  env: Record<string, string | undefined> = process.env,
): VercelDeployEnv {
  const vercel = (env.VERCEL_ENV || "").trim().toLowerCase();
  if (vercel === "preview") return "preview";
  if (vercel === "production") return "production";
  if (vercel === "development") return "development";
  const node = (env.NODE_ENV || "").trim().toLowerCase();
  if (node === "development") return "development";
  if (node === "production" && !vercel) return "unknown";
  return "unknown";
}

function normalizeUrl(raw: string): string {
  return raw.trim().replace(/\/$/, "");
}

/**
 * Resolve the admin Supabase HTTPS URL under fail-closed rules.
 *
 * - Both SUPABASE_URL and NEXT_PUBLIC set with different hosts → blocked.
 * - Preview deploy → admin host must be known Preview project.
 * - Production deploy → admin host must be known Production project.
 * - SUPABASE_URL absent → NEXT_PUBLIC fallback only when host is valid and
 *   matches the deploy environment constraints above.
 */
export function resolveAdminSupabaseUrl(
  env: Record<string, string | undefined> = process.env,
): AdminUrlResolution {
  const deployEnv = detectDeployEnv(env);
  const serverRaw = env.SUPABASE_URL?.trim() || "";
  const publicRaw = env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";

  const serverUrl = serverRaw ? normalizeUrl(serverRaw) : "";
  const publicUrl = publicRaw ? normalizeUrl(publicRaw) : "";

  const serverHost = serverUrl ? hostFromUrl(serverUrl) : null;
  const publicHost = publicUrl ? hostFromUrl(publicUrl) : null;

  if (serverUrl && publicUrl) {
    if (!serverHost || !isValidSupabaseHttpsUrl(serverUrl)) {
      return {
        ok: false,
        url: null,
        host: null,
        source: "SUPABASE_URL",
        deployEnv,
        reason: "malformed_url",
      };
    }
    if (!publicHost || !isValidSupabaseHttpsUrl(publicUrl)) {
      return {
        ok: false,
        url: null,
        host: null,
        source: "NEXT_PUBLIC_SUPABASE_URL",
        deployEnv,
        reason: "malformed_url",
      };
    }
    if (serverHost !== publicHost) {
      return {
        ok: false,
        url: null,
        host: null,
        source: "SUPABASE_URL",
        deployEnv,
        reason: "hosts_mismatch",
      };
    }
    return enforceDeployHost({
      okCandidate: true,
      url: serverUrl,
      host: serverHost,
      source: "SUPABASE_URL",
      deployEnv,
    });
  }

  if (serverUrl) {
    if (!serverHost || !isValidSupabaseHttpsUrl(serverUrl)) {
      return {
        ok: false,
        url: null,
        host: null,
        source: "SUPABASE_URL",
        deployEnv,
        reason: "malformed_url",
      };
    }
    return enforceDeployHost({
      okCandidate: true,
      url: serverUrl,
      host: serverHost,
      source: "SUPABASE_URL",
      deployEnv,
    });
  }

  if (publicUrl) {
    if (!publicHost || !isValidSupabaseHttpsUrl(publicUrl)) {
      return {
        ok: false,
        url: null,
        host: null,
        source: "NEXT_PUBLIC_SUPABASE_URL",
        deployEnv,
        reason: "malformed_url",
      };
    }
    // Explicit safe fallback: only when public host satisfies deploy constraints.
    const enforced = enforceDeployHost({
      okCandidate: true,
      url: publicUrl,
      host: publicHost,
      source: "NEXT_PUBLIC_SUPABASE_URL",
      deployEnv,
    });
    if (!enforced.ok) {
      return {
        ...enforced,
        reason:
          enforced.reason === "preview_requires_preview_host" ||
          enforced.reason === "production_requires_prod_host"
            ? "fallback_not_safe"
            : enforced.reason,
      };
    }
    return enforced;
  }

  return {
    ok: false,
    url: null,
    host: null,
    source: "missing",
    deployEnv,
    reason: "missing_url",
  };
}

function enforceDeployHost(input: {
  okCandidate: true;
  url: string;
  host: string;
  source: "SUPABASE_URL" | "NEXT_PUBLIC_SUPABASE_URL";
  deployEnv: VercelDeployEnv;
}): AdminUrlResolution {
  if (input.deployEnv === "preview" && input.host !== KNOWN_PREVIEW_SUPABASE_HOST) {
    return {
      ok: false,
      url: null,
      host: null,
      source: input.source,
      deployEnv: input.deployEnv,
      reason: "preview_requires_preview_host",
    };
  }
  if (input.deployEnv === "production" && input.host !== KNOWN_PROD_SUPABASE_HOST) {
    return {
      ok: false,
      url: null,
      host: null,
      source: input.source,
      deployEnv: input.deployEnv,
      reason: "production_requires_prod_host",
    };
  }
  return {
    ok: true,
    url: input.url,
    host: input.host,
    source: input.source,
    deployEnv: input.deployEnv,
  };
}
