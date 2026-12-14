/**
 * Integration readiness — video & Shopify.
 * Keep operational:false in plan-access until a real provider is configured.
 * No paid subscriptions are created from this module.
 */

export type IntegrationReadiness = {
  id: "videos" | "shopify";
  status: "gated" | "ready_to_wire";
  officialPath: string;
  estimatedSetupCost: string;
  blockers: string[];
  nextSteps: string[];
};

export const VIDEO_INTEGRATION: IntegrationReadiness = {
  id: "videos",
  status: "gated",
  officialPath: "OpenAI / specialized video API (to choose) via server route /api/media/video",
  estimatedSetupCost:
    "Variable per second of generated video — often $0.05–$0.50+/s depending on provider. Do not enable without budget approval.",
  blockers: [
    "No video provider API key configured",
    "Storage + signed URL pipeline for video not implemented",
    "UI still gated with operational:false",
  ],
  nextSteps: [
    "Compare official provider docs and per-second pricing",
    "Add env VIDEO_PROVIDER + key (Preview only)",
    "Implement /api/media/video end-to-end then flip operational:true",
  ],
};

export const SHOPIFY_INTEGRATION: IntegrationReadiness = {
  id: "shopify",
  status: "gated",
  officialPath:
    "Shopify Partner / Dev Dashboard → OAuth or client-credentials for org stores → GraphQL Admin API",
  estimatedSetupCost:
    "Partner account free. Custom app for one merchant: no App Store fee. Public App Store listing: one-time ~$19 USD registration (only if publishing publicly).",
  blockers: [
    "No SHOPIFY_CLIENT_ID / SECRET in env",
    "OAuth callback routes not implemented",
    "Token storage encryption not implemented",
  ],
  nextSteps: [
    "Create Partner org + custom app (human)",
    "Scopes: read_products (minimum)",
    "Wire install + callback on Preview, then enable Business tool",
  ],
};

export function listGatedIntegrations() {
  return [VIDEO_INTEGRATION, SHOPIFY_INTEGRATION];
}
