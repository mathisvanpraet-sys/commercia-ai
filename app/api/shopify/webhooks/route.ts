import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

/**
 * Shopify webhook receiver (HMAC verified).
 * Acknowledges topics; no store mutation from webhooks.
 */
export async function POST(request: Request) {
  const secret = process.env.SHOPIFY_CLIENT_SECRET?.trim();
  if (!secret) {
    return NextResponse.json({ error: "Webhook non configuré." }, { status: 503 });
  }

  const raw = Buffer.from(await request.arrayBuffer());
  const hmacHeader = request.headers.get("x-shopify-hmac-sha256") ?? "";
  const digest = createHmac("sha256", secret).update(raw).digest("base64");
  const a = Buffer.from(hmacHeader);
  const b = Buffer.from(digest);
  if (!hmacHeader || a.length !== b.length || !timingSafeEqual(a, b)) {
    return NextResponse.json({ error: "Signature invalide." }, { status: 401 });
  }

  const topic = request.headers.get("x-shopify-topic") ?? "unknown";
  const shop = request.headers.get("x-shopify-shop-domain") ?? "";

  // Acknowledge only — never trust webhook body to mutate another org's data.
  return NextResponse.json({
    ok: true,
    received: true,
    topic,
    shop: shop.slice(0, 80),
    notice: "Webhook accepté. Aucune écriture boutique ni débit de quota.",
  });
}
