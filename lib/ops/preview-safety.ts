/**
 * Preview / Production host guards for local scripts.
 * Never write to Production from a developer machine whose .env.local still points at Prod.
 */

export const KNOWN_PROD_SUPABASE_HOST = "syptbvgoahwbhxqotmdr.supabase.co";
export const KNOWN_PREVIEW_SUPABASE_HOST = "livffvwtlwlyrfqetbwz.supabase.co";

export const DEFAULT_PREVIEW_BASE_URL =
  "https://commercia-ai-git-stripe-test-mathisvanpraet-6611.vercel.app";

export function hostFromUrl(raw: string | null | undefined): string | null {
  if (!raw?.trim()) return null;
  try {
    return new URL(raw.trim()).hostname.toLowerCase();
  } catch {
    return null;
  }
}

export function isKnownProdSupabaseUrl(url: string | null | undefined): boolean {
  const host = hostFromUrl(url);
  return host === KNOWN_PROD_SUPABASE_HOST;
}

export function isKnownPreviewSupabaseUrl(url: string | null | undefined): boolean {
  const host = hostFromUrl(url);
  return host === KNOWN_PREVIEW_SUPABASE_HOST;
}

/** Local scripts must refuse mutating APIs when env still targets Production. */
export function assertSafeForPreviewWrites(input: {
  supabaseUrl?: string | null;
  allowMissingSupabase?: boolean;
}): { ok: true } | { ok: false; reason: string } {
  const url = input.supabaseUrl?.trim() || process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
  if (!url) {
    if (input.allowMissingSupabase) return { ok: true };
    return {
      ok: false,
      reason:
        "Aucune URL Supabase fournie. Pour des écritures Preview, configurez un env Preview dédié (jamais Prod).",
    };
  }
  if (isKnownProdSupabaseUrl(url)) {
    return {
      ok: false,
      reason:
        "Refus : NEXT_PUBLIC_SUPABASE_URL pointe vers le projet Production. Aucune écriture locale autorisée.",
    };
  }
  if (!isKnownPreviewSupabaseUrl(url)) {
    return {
      ok: false,
      reason:
        "Refus : l'hôte Supabase n'est pas le projet Preview connu (commercia-ai-preview). Vérifiez l'environnement.",
    };
  }
  return { ok: true };
}

export function previewRequestHeaders(bypassSecret: string | null | undefined): HeadersInit {
  const headers: Record<string, string> = {
    Accept: "application/json",
    "Content-Type": "application/json",
  };
  const secret = bypassSecret?.trim();
  if (secret) {
    headers["x-vercel-protection-bypass"] = secret;
    // Lets follow-up browser navigations work when the first request sets the cookie.
    headers["x-vercel-set-bypass-cookie"] = "true";
  }
  return headers;
}

/** Never log the bypass value — only whether it was provided. */
export function bypassPresence(secret: string | null | undefined): "present" | "absent" {
  return secret?.trim() ? "present" : "absent";
}
