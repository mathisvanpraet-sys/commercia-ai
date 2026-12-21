import {
  normalizeShopifyWebhookShop,
  verifyShopifyWebhookHmac,
} from "@/lib/integrations/shopify-webhook";
import { createSupabaseAdminClient } from "@/lib/server/supabase-admin";
import { NextResponse } from "next/server";

/**
 * Shopify webhook receiver (HMAC verified).
 * app/uninstalled → revoke matching connections (ciphertext retained until purge policy).
 * Never mutates product data from webhooks.
 */
export async function POST(request: Request) {
  const secret = process.env.SHOPIFY_CLIENT_SECRET?.trim();
  if (!secret) {
    return NextResponse.json({ error: "Webhook non configuré." }, { status: 503 });
  }

  const raw = Buffer.from(await request.arrayBuffer());
  const hmacHeader = request.headers.get("x-shopify-hmac-sha256") ?? "";
  if (!verifyShopifyWebhookHmac(raw, hmacHeader, secret)) {
    return NextResponse.json({ error: "Signature invalide." }, { status: 401 });
  }

  const topic = request.headers.get("x-shopify-topic") ?? "unknown";
  const shop = normalizeShopifyWebhookShop(request.headers.get("x-shopify-shop-domain") ?? "");

  let revoked = 0;
  if (topic === "app/uninstalled" && shop) {
    const admin = createSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json({ error: "Révocation Shopify indisponible." }, { status: 503 });
    }
    const { data, error } = await admin
      .from("shopify_connections")
      .update({ revoked_at: new Date().toISOString() })
      .eq("shop_domain", shop)
      .is("revoked_at", null)
      .select("id");
    if (error) {
      return NextResponse.json({ error: "Révocation Shopify impossible." }, { status: 503 });
    }
    revoked = data?.length ?? 0;
  }

  return NextResponse.json({
    ok: true,
    received: true,
    topic,
    shop: shop.slice(0, 80),
    revoked,
    notice:
      topic === "app/uninstalled"
        ? "Désinstallation reçue. Connexions révoquées côté serveur si présentes."
        : "Webhook accepté. Aucune écriture boutique ni débit de quota.",
  });
}
