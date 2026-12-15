/**
 * Read-only Stripe env audit for Preview/Production deploys.
 * Exposes key KIND prefixes only — never secret values, never full keys.
 */
import {
  readStripeMode,
  readStripePriceMap,
  secretMatchesStripeMode,
  type StripeMode,
} from "../billing/prices.ts";
import { detectDeployEnv, type VercelDeployEnv } from "./supabase-admin-resolve.ts";

export type StripeSecretKind = "sk_test" | "sk_live" | "other" | "missing";
export type StripeWebhookKind = "whsec" | "other" | "missing";

export type StripeEnvAudit = {
  deployEnv: VercelDeployEnv;
  vercelEnvRaw: string | null;
  stripeModeConfigured: string | null;
  /** Effective mode after Preview force-test rules. */
  stripeModeEffective: StripeMode;
  previewForcesTestMode: boolean;
  secretPresent: boolean;
  secretKind: StripeSecretKind;
  webhookPresent: boolean;
  webhookKind: StripeWebhookKind;
  pricePremiumPresent: boolean;
  priceProPresent: boolean;
  priceBusinessPresent: boolean;
  priceMapComplete: boolean;
  secretMatchesMode: boolean;
  /** True when createStripeClient() would succeed under current env. */
  clientReady: boolean;
  previewSafeForTestCheckout: boolean;
  risk:
    | "ok_test"
    | "preview_has_live_secret"
    | "mode_secret_mismatch"
    | "incomplete"
    | "live_ok_production_only";
  notes: string[];
};

function secretKindOf(secret: string): StripeSecretKind {
  if (!secret) return "missing";
  if (secret.startsWith("sk_test_")) return "sk_test";
  if (secret.startsWith("sk_live_")) return "sk_live";
  return "other";
}

function webhookKindOf(secret: string): StripeWebhookKind {
  if (!secret) return "missing";
  if (secret.startsWith("whsec_")) return "whsec";
  return "other";
}

/**
 * Audit process.env without exposing secret values.
 * Safe to return from a server diagnostic endpoint.
 */
export function auditStripeEnv(
  env: Record<string, string | undefined> = process.env,
): StripeEnvAudit {
  const deployEnv = detectDeployEnv(env);
  const vercelEnvRaw = env.VERCEL_ENV?.trim() || null;
  const stripeModeConfigured = env.STRIPE_MODE?.trim() || null;
  const stripeModeEffective = readStripeMode(env.STRIPE_MODE, env.VERCEL_ENV);
  const previewForcesTestMode = vercelEnvRaw === "preview";

  const secret = env.STRIPE_SECRET_KEY?.trim() ?? "";
  const webhook = env.STRIPE_WEBHOOK_SECRET?.trim() ?? "";
  const secretKind = secretKindOf(secret);
  const webhookKind = webhookKindOf(webhook);
  const prices = readStripePriceMap(env);

  const secretMatchesMode = secretMatchesStripeMode(secret, stripeModeEffective);
  const clientReady =
    secretMatchesMode &&
    !(previewForcesTestMode && secretKind === "sk_live") &&
    !(previewForcesTestMode && stripeModeEffective === "live");

  const notes: string[] = [];
  if (previewForcesTestMode) {
    notes.push("VERCEL_ENV=preview → STRIPE_MODE forcé à test (fail-closed).");
  }
  if (secretKind === "sk_live" && previewForcesTestMode) {
    notes.push(
      "STRIPE_SECRET_KEY Preview est sk_live_ — createStripeClient refuse. Remplacer uniquement la variable Preview par sk_test_ (ne pas toucher Production).",
    );
  }
  if (secretKind === "sk_test" && stripeModeEffective === "live") {
    notes.push("Mode live avec clé test — mismatch.");
  }
  if (secretKind === "sk_live" && stripeModeEffective === "test") {
    notes.push("Mode test avec clé live — mismatch (cas Preview typique).");
  }
  if (!prices) {
    notes.push("STRIPE_PRICE_PREMIUM/PRO/BUSINESS incomplets ou non distincts.");
  }
  if (webhookKind === "missing") {
    notes.push("STRIPE_WEBHOOK_SECRET absent — webhooks refusés.");
  }

  let risk: StripeEnvAudit["risk"] = "incomplete";
  if (clientReady && stripeModeEffective === "test" && secretKind === "sk_test" && prices) {
    risk = "ok_test";
  } else if (previewForcesTestMode && secretKind === "sk_live") {
    risk = "preview_has_live_secret";
  } else if (secret && !secretMatchesMode) {
    risk = "mode_secret_mismatch";
  } else if (
    deployEnv === "production" &&
    stripeModeEffective === "live" &&
    secretKind === "sk_live" &&
    secretMatchesMode
  ) {
    risk = "live_ok_production_only";
  } else if (!secret || !prices) {
    risk = "incomplete";
  } else if (!secretMatchesMode) {
    risk = "mode_secret_mismatch";
  }

  return {
    deployEnv,
    vercelEnvRaw,
    stripeModeConfigured,
    stripeModeEffective,
    previewForcesTestMode,
    secretPresent: Boolean(secret),
    secretKind,
    webhookPresent: Boolean(webhook),
    webhookKind,
    pricePremiumPresent: Boolean(env.STRIPE_PRICE_PREMIUM?.trim()),
    priceProPresent: Boolean(env.STRIPE_PRICE_PRO?.trim()),
    priceBusinessPresent: Boolean(env.STRIPE_PRICE_BUSINESS?.trim()),
    priceMapComplete: Boolean(prices),
    secretMatchesMode,
    clientReady,
    previewSafeForTestCheckout:
      previewForcesTestMode && clientReady && secretKind === "sk_test" && Boolean(prices),
    risk,
    notes,
  };
}
