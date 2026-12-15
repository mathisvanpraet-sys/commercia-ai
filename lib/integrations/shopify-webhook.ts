import { createHmac, timingSafeEqual } from "node:crypto";

export function verifyShopifyWebhookHmac(rawBody: Buffer, hmacHeader: string, secret: string) {
  if (!secret || !hmacHeader) return false;
  const digest = createHmac("sha256", secret).update(rawBody).digest("base64");
  const a = Buffer.from(hmacHeader);
  const b = Buffer.from(digest);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function normalizeShopifyWebhookShop(raw: string) {
  return raw.trim().toLowerCase().slice(0, 120);
}
