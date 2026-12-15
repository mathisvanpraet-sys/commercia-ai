import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import {
  isShopifyAppConfigured,
  normalizeShopDomain,
  shopifyCallbackUrl,
  shopifyScopes,
} from "./shopify-config.ts";

export function buildShopifyInstallUrl(input: {
  shop: string;
  origin: string;
  state: string;
}) {
  const shop = normalizeShopDomain(input.shop);
  if (!shop) return null;
  if (!isShopifyAppConfigured()) return null;
  const clientId = process.env.SHOPIFY_CLIENT_ID!.trim();
  const redirectUri = encodeURIComponent(shopifyCallbackUrl(input.origin));
  const scope = encodeURIComponent(shopifyScopes());
  const state = encodeURIComponent(input.state);
  return `https://${shop}/admin/oauth/authorize?client_id=${encodeURIComponent(clientId)}&scope=${scope}&redirect_uri=${redirectUri}&state=${state}`;
}

export function createOAuthState(userId: string, organizationId: string) {
  const nonce = randomBytes(16).toString("hex");
  const payload = Buffer.from(
    JSON.stringify({ userId, organizationId, nonce, exp: Date.now() + 10 * 60_000 }),
    "utf8",
  ).toString("base64url");
  const sig = signState(payload);
  return `${payload}.${sig}`;
}

export function verifyOAuthState(state: string, userId: string) {
  const [payload, sig] = state.split(".");
  if (!payload || !sig) return null;
  const expected = signState(payload);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      userId: string;
      organizationId: string;
      exp: number;
    };
    if (data.userId !== userId) return null;
    if (typeof data.exp !== "number" || data.exp < Date.now()) return null;
    if (!data.organizationId) return null;
    return data;
  } catch {
    return null;
  }
}

function signState(payload: string) {
  const secret = process.env.SHOPIFY_CLIENT_SECRET?.trim() || "missing";
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export async function exchangeShopifyCode(input: {
  shop: string;
  code: string;
}): Promise<{ ok: true; accessToken: string; scope: string } | { ok: false; error: string }> {
  const shop = normalizeShopDomain(input.shop);
  if (!shop) return { ok: false, error: "Boutique invalide." };
  const clientId = process.env.SHOPIFY_CLIENT_ID?.trim();
  const clientSecret = process.env.SHOPIFY_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return { ok: false, error: "App Shopify non configurée." };

  try {
    const response = await fetch(`https://${shop}/admin/oauth/access_token`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code: input.code,
      }),
    });
    const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok || typeof data.access_token !== "string") {
      return { ok: false, error: "Échange OAuth Shopify refusé." };
    }
    return {
      ok: true,
      accessToken: data.access_token,
      scope: typeof data.scope === "string" ? data.scope : "",
    };
  } catch {
    return { ok: false, error: "Réseau OAuth Shopify indisponible." };
  }
}

export function verifyShopifyHmac(query: URLSearchParams) {
  const secret = process.env.SHOPIFY_CLIENT_SECRET?.trim();
  if (!secret) return false;
  const hmac = query.get("hmac");
  if (!hmac) return false;
  const entries: string[] = [];
  query.forEach((value, key) => {
    if (key === "hmac") return;
    entries.push(`${key}=${value}`);
  });
  entries.sort();
  const message = entries.join("&");
  const digest = createHmac("sha256", secret).update(message).digest("hex");
  try {
    const a = Buffer.from(digest, "utf8");
    const b = Buffer.from(hmac, "utf8");
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}
