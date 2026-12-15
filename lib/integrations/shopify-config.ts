/**
 * Shopify app configuration (Custom app / Partner).
 * Tokens never go to the browser.
 */

export function isShopifyAppConfigured() {
  const id = process.env.SHOPIFY_CLIENT_ID?.trim();
  const secret = process.env.SHOPIFY_CLIENT_SECRET?.trim();
  const enc = process.env.SHOPIFY_TOKEN_ENCRYPTION_KEY?.trim();
  return Boolean(id && secret && enc && enc.length >= 32);
}

export function shopifyScopes() {
  // Minimal: read products for AI copy; write only when publishing after human confirm.
  return (
    process.env.SHOPIFY_SCOPES?.trim() ||
    "read_products,write_products"
  );
}

export function shopifyCallbackUrl(origin: string) {
  return `${origin.replace(/\/$/, "")}/api/shopify/callback`;
}

export function normalizeShopDomain(raw: string) {
  let shop = raw.trim().toLowerCase();
  shop = shop.replace(/^https?:\/\//, "").replace(/\/$/, "");
  if (!shop.endsWith(".myshopify.com")) {
    if (/^[a-z0-9][a-z0-9-]*$/.test(shop)) shop = `${shop}.myshopify.com`;
  }
  if (!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(shop)) return null;
  return shop;
}
