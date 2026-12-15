import { isShopifyAppConfigured, normalizeShopDomain } from "@/lib/integrations/shopify-config";
import { buildShopifyInstallUrl, createOAuthState } from "@/lib/integrations/shopify-oauth";
import { SHOPIFY_INTEGRATION } from "@/lib/integrations/upcoming";
import { withBusinessOrg } from "@/lib/server/org-route";
import { gateShopifyToolCall } from "@/lib/server/shopify-tool-gate";
import { appOrigin } from "@/lib/site";
import { NextResponse } from "next/server";

/** Start Shopify OAuth. Owner/admin only. Tokens never returned to the browser. */
export async function POST(request: Request) {
  const ctx = await withBusinessOrg("establishments.write");
  if ("error" in ctx) return ctx.error;
  const toolGate = gateShopifyToolCall({
    plan: ctx.account.plan,
    isAdmin: ctx.account.isAdmin,
  });
  if (toolGate) return toolGate;
  if (ctx.membership.role !== "owner" && ctx.membership.role !== "admin") {
    return NextResponse.json(
      { error: "Seuls le propriétaire ou un administrateur peuvent connecter Shopify." },
      { status: 403 },
    );
  }

  if (!isShopifyAppConfigured()) {
    return NextResponse.json(
      {
        error: "Application Shopify non configurée sur ce déploiement.",
        readiness: SHOPIFY_INTEGRATION,
        configHint: {
          SHOPIFY_CLIENT_ID: "required",
          SHOPIFY_CLIENT_SECRET: "required",
          SHOPIFY_TOKEN_ENCRYPTION_KEY: "min 32 chars",
          SHOPIFY_SCOPES: "optional, default read_products,write_products",
        },
      },
      { status: 503 },
    );
  }

  const body = await request.json().catch(() => null);
  const shop = normalizeShopDomain(typeof body?.shop === "string" ? body.shop : "");
  if (!shop) {
    return NextResponse.json(
      { error: "Indiquez un domaine boutique valide (ex. ma-boutique.myshopify.com)." },
      { status: 400 },
    );
  }

  const origin = appOrigin(request);
  const state = createOAuthState(ctx.authUser.id, ctx.membership.organizationId);
  const url = buildShopifyInstallUrl({ shop, origin, state });
  if (!url) {
    return NextResponse.json({ error: "Impossible de construire l'URL OAuth." }, { status: 500 });
  }

  return NextResponse.json({
    installUrl: url,
    shop,
    notice: "Redirection OAuth Shopify. Aucun jeton n'est exposé au navigateur.",
  });
}
