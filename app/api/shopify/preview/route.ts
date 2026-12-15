import { buildShopifyCopyPreview } from "@/lib/integrations/shopify-copy";
import { withBusinessOrg } from "@/lib/server/org-route";
import { appendShopifyChangeLog } from "@/lib/server/shopify-change-log";
import { gateShopifyToolCall } from "@/lib/server/shopify-tool-gate";
import { NextResponse } from "next/server";

/**
 * Preview Shopify product copy before any write.
 * Local heuristic only — no paid AI, no Shopify mutation.
 */
export async function POST(request: Request) {
  const ctx = await withBusinessOrg("content.edit");
  if ("error" in ctx) return ctx.error;
  const toolGate = gateShopifyToolCall({
    plan: ctx.account.plan,
    isAdmin: ctx.account.isAdmin,
  });
  if (toolGate) return toolGate;

  const body = await request.json().catch(() => null);
  const title = typeof body?.title === "string" ? body.title : "";
  const description = typeof body?.description === "string" ? body.description : "";
  const sector = typeof body?.sector === "string" ? body.sector : "";
  const productId = typeof body?.productId === "string" ? body.productId : "";
  const shopDomain = typeof body?.shopDomain === "string" ? body.shopDomain : "unknown.myshopify.com";
  if (title.trim().length < 2) {
    return NextResponse.json({ error: "Titre produit requis." }, { status: 400 });
  }

  const preview = buildShopifyCopyPreview({ title, description, sector });
  await appendShopifyChangeLog(ctx.admin, {
    organizationId: ctx.membership.organizationId,
    shopDomain,
    productId,
    action: "preview",
    beforeTitle: preview.before.title,
    afterTitle: preview.after.title,
    beforeDescription: preview.before.description,
    afterDescription: preview.after.description,
    actorUserId: ctx.authUser.id,
    meta: { paidAiUsed: false },
  });
  return NextResponse.json({ preview });
}
