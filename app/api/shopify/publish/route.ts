import { isShopifyPublishEnabled } from "@/lib/integrations/shopify-copy";
import { withBusinessOrg } from "@/lib/server/org-route";
import { appendShopifyChangeLog } from "@/lib/server/shopify-change-log";
import { gateShopifyToolCall } from "@/lib/server/shopify-tool-gate";
import { NextResponse } from "next/server";

/**
 * Human-confirmed Shopify product update.
 * Blocked unless SHOPIFY_PUBLISH_ENABLED=1 (explicit owner opt-in).
 * Never auto-publishes from preview alone.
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
  const confirmed = body?.confirm === true;
  const productId = typeof body?.productId === "string" ? body.productId.trim() : "";
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  const description = typeof body?.description === "string" ? body.description : "";
  const shopDomain = typeof body?.shopDomain === "string" ? body.shopDomain : "unknown.myshopify.com";

  if (!confirmed) {
    return NextResponse.json(
      { error: "Validation humaine requise (confirm: true). Aucune écriture effectuée." },
      { status: 400 },
    );
  }
  if (!productId || title.length < 2) {
    return NextResponse.json({ error: "productId et title requis." }, { status: 400 });
  }

  if (!isShopifyPublishEnabled()) {
    await appendShopifyChangeLog(ctx.admin, {
      organizationId: ctx.membership.organizationId,
      shopDomain,
      productId,
      action: "publish_blocked",
      afterTitle: title,
      afterDescription: description,
      actorUserId: ctx.authUser.id,
      meta: { reason: "SHOPIFY_PUBLISH_ENABLED≠1" },
    });
    return NextResponse.json(
      {
        error:
          "Publication Shopify désactivée (SHOPIFY_PUBLISH_ENABLED≠1). Prévisualisation seule autorisée.",
        published: false,
      },
      { status: 403 },
    );
  }

  await appendShopifyChangeLog(ctx.admin, {
    organizationId: ctx.membership.organizationId,
    shopDomain,
    productId,
    action: "publish_attempt",
    afterTitle: title,
    afterDescription: description,
    actorUserId: ctx.authUser.id,
  });

  // Live GraphQL write intentionally not executed in this build until owner enables
  // SHOPIFY_PUBLISH_ENABLED and validates a disposable shop. Fail closed.
  await appendShopifyChangeLog(ctx.admin, {
    organizationId: ctx.membership.organizationId,
    shopDomain,
    productId,
    action: "publish_error",
    afterTitle: title,
    afterDescription: description,
    actorUserId: ctx.authUser.id,
    meta: { reason: "live_write_not_wired" },
  });
  return NextResponse.json(
    {
      error:
        "Publication live non exécutée dans cette version — activez et validez d'abord sur boutique jetable.",
      published: false,
      intended: { productId, titleLength: title.length, descriptionLength: description.length },
    },
    { status: 501 },
  );
}
