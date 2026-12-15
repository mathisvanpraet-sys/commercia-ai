import { decryptSecret } from "@/lib/integrations/shopify-crypto";
import { isShopifyPublishEnabled } from "@/lib/integrations/shopify-copy";
import {
  assertShopifyPublishHumanConfirm,
  executeShopifyProductUpdate,
  isShopifyLiveWriteEnabled,
  SHOPIFY_PUBLISH_CONFIRM_PHRASE,
} from "@/lib/integrations/shopify-publish";
import { withBusinessOrg } from "@/lib/server/org-route";
import { appendShopifyChangeLog } from "@/lib/server/shopify-change-log";
import { gateShopifyToolCall } from "@/lib/server/shopify-tool-gate";
import { NextResponse } from "next/server";

/**
 * Human-confirmed Shopify product update.
 * Gates:
 *  1) confirm:true + exact confirmPhrase
 *  2) SHOPIFY_PUBLISH_ENABLED=1
 *  3) SHOPIFY_LIVE_WRITE=1 for real GraphQL mutation
 * Never returns published:true unless Shopify acknowledges product.id.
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
  const human = assertShopifyPublishHumanConfirm({
    confirm: body?.confirm,
    confirmPhrase: body?.confirmPhrase,
  });
  if (!human.ok) {
    return NextResponse.json(
      { error: human.error, published: false },
      { status: human.status },
    );
  }

  const productId = typeof body?.productId === "string" ? body.productId.trim() : "";
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  const description = typeof body?.description === "string" ? body.description : "";
  const shopDomainRaw =
    typeof body?.shopDomain === "string" ? body.shopDomain.trim().toLowerCase() : "";
  const connectionId =
    typeof body?.connectionId === "string" ? body.connectionId.trim() : "";

  if (!productId || title.length < 2) {
    return NextResponse.json(
      { error: "productId et title requis.", published: false },
      { status: 400 },
    );
  }

  if (!isShopifyPublishEnabled()) {
    await appendShopifyChangeLog(ctx.admin, {
      organizationId: ctx.membership.organizationId,
      shopDomain: shopDomainRaw || "unknown.myshopify.com",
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
        requirePhrase: SHOPIFY_PUBLISH_CONFIRM_PHRASE,
      },
      { status: 403 },
    );
  }

  await appendShopifyChangeLog(ctx.admin, {
    organizationId: ctx.membership.organizationId,
    shopDomain: shopDomainRaw || "unknown.myshopify.com",
    productId,
    action: "publish_attempt",
    afterTitle: title,
    afterDescription: description,
    actorUserId: ctx.authUser.id,
    meta: { liveWrite: isShopifyLiveWriteEnabled() },
  });

  if (!isShopifyLiveWriteEnabled()) {
    await appendShopifyChangeLog(ctx.admin, {
      organizationId: ctx.membership.organizationId,
      shopDomain: shopDomainRaw || "unknown.myshopify.com",
      productId,
      action: "publish_error",
      afterTitle: title,
      afterDescription: description,
      actorUserId: ctx.authUser.id,
      meta: { reason: "SHOPIFY_LIVE_WRITE≠1", published: false },
    });
    return NextResponse.json(
      {
        error:
          "Écriture live non activée (SHOPIFY_LIVE_WRITE≠1). Aucune modification boutique. Validation humaine OK, mutation non exécutée.",
        published: false,
        intended: {
          productId,
          titleLength: title.length,
          descriptionLength: description.length,
        },
      },
      { status: 501 },
    );
  }

  let query = ctx.admin
    .from("shopify_connections")
    .select("id, shop_domain, access_token_ciphertext")
    .eq("organization_id", ctx.membership.organizationId)
    .is("revoked_at", null);
  if (connectionId) query = query.eq("id", connectionId);
  if (shopDomainRaw) query = query.eq("shop_domain", shopDomainRaw);
  const { data: conn } = await query
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!conn) {
    await appendShopifyChangeLog(ctx.admin, {
      organizationId: ctx.membership.organizationId,
      shopDomain: shopDomainRaw || "unknown.myshopify.com",
      productId,
      action: "publish_error",
      afterTitle: title,
      afterDescription: description,
      actorUserId: ctx.authUser.id,
      meta: { reason: "no_active_connection", published: false },
    });
    return NextResponse.json(
      { error: "Aucune connexion Shopify active pour cette boutique.", published: false },
      { status: 404 },
    );
  }

  let token: string;
  try {
    token = decryptSecret(conn.access_token_ciphertext);
  } catch {
    return NextResponse.json(
      { error: "Jeton boutique illisible.", published: false },
      { status: 500 },
    );
  }

  const result = await executeShopifyProductUpdate({
    shopDomain: conn.shop_domain,
    accessToken: token,
    productGid: productId,
    title,
    descriptionHtml: description,
  });

  if (!result.ok) {
    await appendShopifyChangeLog(ctx.admin, {
      organizationId: ctx.membership.organizationId,
      shopDomain: conn.shop_domain,
      productId,
      action: "publish_error",
      afterTitle: title,
      afterDescription: description,
      actorUserId: ctx.authUser.id,
      meta: { reason: result.error, published: false },
    });
    return NextResponse.json(
      { error: result.error, published: false },
      { status: result.httpStatus && result.httpStatus >= 400 ? 502 : 502 },
    );
  }

  await appendShopifyChangeLog(ctx.admin, {
    organizationId: ctx.membership.organizationId,
    shopDomain: conn.shop_domain,
    productId: result.productId,
    action: "publish_ok",
    afterTitle: title,
    afterDescription: description,
    actorUserId: ctx.authUser.id,
    meta: { published: true },
  });

  return NextResponse.json({
    ok: true,
    published: true,
    productId: result.productId,
    shopDomain: conn.shop_domain,
    notice: "Produit mis à jour sur Shopify (confirmation GraphQL reçue).",
  });
}
