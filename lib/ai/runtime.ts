/**
 * AI spend controls.
 * - Strict test mode: unit tests / AI_TEST_MODE never call a live provider.
 * - Preview lock: Vercel Preview never calls a live provider, for every account.
 * Browser clients cannot change VERCEL_ENV or the Preview Supabase host.
 * Production stays live unless strict test mode is on.
 *
 * Override: AI_TEST_MODE=off keeps the live path even under `node --test` (gateway unit tests only).
 * AI_TEST_MODE cannot unlock Preview.
 */

const PREVIEW_SUPABASE_HOST = "livffvwtlwlyrfqetbwz.supabase.co";

function envFlag(name: string): string {
  return process.env[name]?.trim().toLowerCase() ?? "";
}

function supabaseHost(): string {
  const raw = process.env.SUPABASE_URL?.trim() || process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
  try {
    return new URL(raw).hostname.toLowerCase();
  } catch {
    return "";
  }
}

export function isAiStrictTestMode(): boolean {
  const flag = envFlag("AI_TEST_MODE");
  if (flag === "off" || flag === "0" || flag === "live") return false;
  if (flag === "strict" || flag === "1" || flag === "true" || flag === "on") return true;
  if (process.env.NODE_TEST_CONTEXT) return true;
  if (process.argv.includes("--test")) return true;
  if (process.env.npm_lifecycle_event === "test") return true;
  return false;
}

/** Server-only Preview spend lock. Not readable or writable from the browser. */
export function isPreviewAiSpendLocked(): boolean {
  if ((process.env.VERCEL_ENV ?? "").trim() === "preview") return true;
  return supabaseHost() === PREVIEW_SUPABASE_HOST;
}

/** Simulate provider payloads instead of calling OpenAI. */
export function mustSimulateAiProvider(): boolean {
  return isAiStrictTestMode() || isPreviewAiSpendLocked();
}

export function previewAiSimulationPrefix(): string {
  return "Simulation Preview — aucun appel IA facturable.\n\n";
}

export function videoPreviewBlockedMessage(): string {
  return "Preview : la génération vidéo réelle est bloquée. Aucun appel IA facturable n'a été effectué.";
}

export function liveAiBlockedReason(): string | null {
  if (isPreviewAiSpendLocked()) {
    return "Preview : les appels IA facturables sont bloqués côté serveur.";
  }
  if (!isAiStrictTestMode()) return null;
  return "Mode de test strict : aucune génération réelle n'est autorisée.";
}
