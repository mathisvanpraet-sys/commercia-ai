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
  providersCompared?: Array<{ name: string; notes: string; costHint: string }>;
  blockers: string[];
  nextSteps: string[];
};

export const VIDEO_INTEGRATION: IntegrationReadiness = {
  id: "videos",
  status: "gated",
  officialPath: "Server route /api/media/video → chosen provider Images/Video API → private Storage + signed URL",
  estimatedSetupCost:
    "Order of magnitude: often several cents to tens of cents per second of video. Do not enable without a monthly budget cap.",
  providersCompared: [
    {
      name: "OpenAI (Sora / video tooling when org-enabled)",
      notes: "Same vendor as images; check current org access and usage limits in OpenAI dashboard.",
      costHint: "Usage-based; verify live price table before enabling.",
    },
    {
      name: "Runway / similar creative video APIs",
      notes: "Strong creative controls; separate billing account and ToS review required.",
      costHint: "Typically credit packs or per-second; often higher than still images.",
    },
    {
      name: "Luma / other gen-video APIs",
      notes: "Evaluate latency, watermark policy, commercial license.",
      costHint: "Compare per-second + storage egress.",
    },
  ],
  blockers: [
    "No video provider API key configured",
    "Storage + signed URL pipeline for video not implemented",
    "UI still gated with operational:false",
    "No human budget approval for per-second spend",
  ],
  nextSteps: [
    "Pick one provider after comparing commercial license + FR data processing",
    "Add env VIDEO_PROVIDER + key on Preview only",
    "Implement /api/media/video end-to-end, then flip operational:true",
  ],
};

export const SHOPIFY_INTEGRATION: IntegrationReadiness = {
  id: "shopify",
  status: "gated",
  officialPath:
    "Shopify Partner / Dev Dashboard → OAuth (or client credentials for org-owned stores) → GraphQL Admin API (read_products minimum)",
  estimatedSetupCost:
    "Partner account: free. Custom app for one merchant: no App Store fee. Public App Store listing: one-time ~$19 USD registration only if publishing publicly.",
  providersCompared: [
    {
      name: "Custom app (single boutique)",
      notes: "Best first step for Commercia AI Business: install link + OAuth callback on Preview.",
      costHint: "No Shopify fee for custom apps used by the developing merchant.",
    },
    {
      name: "Public App Store app",
      notes: "Requires app review, billing API if charging, and Partner registration fee.",
      costHint: "~$19 USD one-time Partner registration + ongoing compliance work.",
    },
  ],
  blockers: [
    "No SHOPIFY_CLIENT_ID / SECRET in env",
    "OAuth callback routes not implemented",
    "Token storage encryption not implemented",
    "No merchant authorization to connect a real shop",
  ],
  nextSteps: [
    "Create Partner org + custom app (human)",
    "Scopes: read_products (then read_inventory if needed)",
    "Wire install + callback on Preview, encrypt tokens, then enable Business tool",
  ],
};

export function listGatedIntegrations() {
  return [VIDEO_INTEGRATION, SHOPIFY_INTEGRATION];
}
