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
    "VIDEO_PROVIDER unset on this deployment",
    "VIDEO_LIVE_ENABLED≠1 blocks paid OpenAI calls (intentional)",
    "Bucket creation-videos requires Preview migration add-video-storage-v1.sql",
    "No human budget approval for per-second spend",
  ],
  nextSteps: [
    "Apply add-video-storage-v1.sql on Preview",
    "Set VIDEO_PROVIDER=openai on Preview + OPENAI/VIDEO key (Sora model default)",
    "Owner sets VIDEO_LIVE_ENABLED=1 only when ready to spend",
    "Completed jobs ingest to private Storage then record_video_creation (debit on save only)",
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
    "SHOPIFY_CLIENT_ID / SECRET / TOKEN_ENCRYPTION_KEY unset",
    "Table shopify_connections requires Preview migration confirmation",
    "Partner custom app + callback URL must match Preview host",
    "SHOPIFY_PUBLISH_ENABLED≠1 blocks publish route (intentional)",
    "SHOPIFY_LIVE_WRITE≠1 blocks GraphQL productUpdate (intentional)",
    "No merchant authorization to connect a real shop yet",
  ],
  nextSteps: [
    "Create Partner custom app; set env on Preview",
    "Apply add-shopify-connections-v1.sql + add-shopify-change-log-v1.sql on Preview",
    "Connect a disposable shop; verify product read",
    "Preview via /api/shopify/preview; publish only with PUBLISH_ENABLED + LIVE_WRITE + phrase PUBLIER SUR SHOPIFY",
  ],
};

export function listGatedIntegrations() {
  return [VIDEO_INTEGRATION, SHOPIFY_INTEGRATION];
}
