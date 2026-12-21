/**
 * Preview-only: let Stripe TEST reach /api/billing/webhook through Vercel Authentication.
 * Uses the existing automation bypass secret from the deployment runtime.
 * Never logs or returns the secret or the full webhook URL.
 */

import { STRIPE_WEBHOOK_PATH, VERCEL_PROTECTION_BYPASS_QUERY } from "../ops/webhook-bypass-lock.ts";
import { KNOWN_PREVIEW_SUPABASE_HOST } from "../ops/preview-safety.ts";

export type PreviewWebhookBypassResult = {
  ok: boolean;
  skipped: boolean;
  reason: string;
  updated: number;
  alreadyConfigured: number;
  candidates: number;
  selfTest?: {
    signedStatus: number | null;
    duplicate: boolean | null;
    unsignedStatus: number | null;
    otherRouteStatus: number | null;
  };
};

function supabaseHost(): string {
  const raw = process.env.SUPABASE_URL?.trim() || process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
  try {
    return new URL(raw).hostname.toLowerCase();
  } catch {
    return "";
  }
}

export function previewWebhookTargetOrigin(): string | null {
  const vercelUrl = process.env.VERCEL_URL?.trim().replace(/^https?:\/\//i, "") ?? "";
  if (!vercelUrl) return null;
  return `https://${vercelUrl.replace(/\/$/, "")}`;
}

export function buildPreviewStripeWebhookUrl(origin: string, bypassSecret: string): string {
  const url = new URL(STRIPE_WEBHOOK_PATH, origin.endsWith("/") ? origin : `${origin}/`);
  url.searchParams.set(VERCEL_PROTECTION_BYPASS_QUERY, bypassSecret);
  return url.toString();
}

export function inspectWebhookUrl(raw: string): {
  host: string;
  path: string;
  hasBypassQuery: boolean;
  livemodeHint: "unknown";
} {
  try {
    const url = new URL(raw);
    return {
      host: url.hostname.toLowerCase(),
      path: url.pathname,
      hasBypassQuery: Boolean(url.searchParams.get(VERCEL_PROTECTION_BYPASS_QUERY)?.trim()),
      livemodeHint: "unknown",
    };
  } catch {
    return { host: "", path: "", hasBypassQuery: false, livemodeHint: "unknown" };
  }
}

function isPreviewRuntime(): boolean {
  if ((process.env.VERCEL_ENV ?? "").trim() !== "preview") return false;
  const host = supabaseHost();
  if (host !== KNOWN_PREVIEW_SUPABASE_HOST) return false;
  const stripeKey = process.env.STRIPE_SECRET_KEY?.trim() ?? "";
  if (stripeKey.startsWith("sk_live_")) return false;
  return true;
}

async function postJson(url: string, body: string, headers: Record<string, string>) {
  const response = await fetch(url, { method: "POST", headers, body });
  let json: Record<string, unknown> | null = null;
  try {
    json = (await response.json()) as Record<string, unknown>;
  } catch {
    json = null;
  }
  return { status: response.status, json };
}

export async function ensurePreviewStripeWebhookBypass(): Promise<PreviewWebhookBypassResult> {
  if (!isPreviewRuntime()) {
    return {
      ok: true,
      skipped: true,
      reason: "not_preview_runtime",
      updated: 0,
      alreadyConfigured: 0,
      candidates: 0,
    };
  }

  const origin = previewWebhookTargetOrigin();
  const bypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET?.trim() ?? "";
  const stripeKey = process.env.STRIPE_SECRET_KEY?.trim() ?? "";
  if (!origin || bypass.length < 16) {
    return {
      ok: false,
      skipped: false,
      reason: "bypass_or_origin_missing",
      updated: 0,
      alreadyConfigured: 0,
      candidates: 0,
    };
  }
  if (!stripeKey.startsWith("sk_test_")) {
    return {
      ok: false,
      skipped: false,
      reason: "stripe_test_key_required",
      updated: 0,
      alreadyConfigured: 0,
      candidates: 0,
    };
  }

  const Stripe = (await import("stripe")).default;
  const stripe = new Stripe(stripeKey);
  const desired = buildPreviewStripeWebhookUrl(origin, bypass);
  const listed = await stripe.webhookEndpoints.list({ limit: 20 });
  let updated = 0;
  let alreadyConfigured = 0;
  let candidates = 0;

  for (const endpoint of listed.data) {
    if (endpoint.livemode) continue;
    const info = inspectWebhookUrl(endpoint.url);
    if (info.path !== STRIPE_WEBHOOK_PATH) continue;
    if (!info.host.endsWith(".vercel.app")) continue;
    if (info.host.includes("commercia-ai-one")) continue;
    candidates += 1;
    if (endpoint.url === desired) {
      alreadyConfigured += 1;
      continue;
    }
    await stripe.webhookEndpoints.update(endpoint.id, { url: desired });
    updated += 1;
  }

  return {
    ok: candidates > 0 && (updated > 0 || alreadyConfigured > 0),
    skipped: false,
    reason: candidates === 0 ? "no_test_webhook_candidate" : "configured",
    updated,
    alreadyConfigured,
    candidates,
  };
}

/** Must run only after the server is ready. register() cannot self-fetch without deadlocking. */
export async function runPreviewWebhookSelfTest(): Promise<PreviewWebhookBypassResult["selfTest"]> {
  const origin = previewWebhookTargetOrigin();
  const bypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET?.trim() ?? "";
  const stripeKey = process.env.STRIPE_SECRET_KEY?.trim() ?? "";
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim() ?? "";
  if (!origin || bypass.length < 16 || !stripeKey.startsWith("sk_test_") || !webhookSecret.startsWith("whsec_")) {
    return {
      signedStatus: null,
      duplicate: null,
      unsignedStatus: null,
      otherRouteStatus: null,
    };
  }
  const Stripe = (await import("stripe")).default;
  const stripe = new Stripe(stripeKey);
  const webhookUrl = buildPreviewStripeWebhookUrl(origin, bypass);
  const generateUrl = new URL("/api/generate", `${origin}/`);
  generateUrl.searchParams.set(VERCEL_PROTECTION_BYPASS_QUERY, bypass);
  const payload = JSON.stringify({
    id: `evt_preview_boot_${Date.now()}`,
    object: "event",
    api_version: "2024-11-20.acacia",
    created: Math.floor(Date.now() / 1000),
    type: "ping",
    livemode: false,
    pending_webhooks: 1,
    request: { id: null, idempotency_key: null },
    data: { object: { id: "ping_preview_boot" } },
  });
  const header = stripe.webhooks.generateTestHeaderString({ payload, secret: webhookSecret });
  const first = await postJson(webhookUrl, payload, {
    "Content-Type": "application/json",
    "Stripe-Signature": header,
  });
  const second = await postJson(webhookUrl, payload, {
    "Content-Type": "application/json",
    "Stripe-Signature": header,
  });
  const unsigned = await postJson(webhookUrl, payload, {
    "Content-Type": "application/json",
  });
  const other = await postJson(generateUrl.toString(), "{}", {
    "Content-Type": "application/json",
  });
  return {
    signedStatus: first.status,
    duplicate: second.json?.duplicate === true,
    unsignedStatus: unsigned.status,
    otherRouteStatus: other.status,
  };
}
