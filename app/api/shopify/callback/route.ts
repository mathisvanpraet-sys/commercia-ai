import { normalizeShopDomain } from "@/lib/integrations/shopify-config";
import { encryptSecret } from "@/lib/integrations/shopify-crypto";
import {
  exchangeShopifyCode,
  verifyOAuthState,
  verifyShopifyHmac,
} from "@/lib/integrations/shopify-oauth";
import { accountContext } from "@/lib/server/account-source";
import { listMembershipsForUser } from "@/lib/server/org";
import { gateShopifyToolCall } from "@/lib/server/shopify-tool-gate";
import { createSupabaseAdminClient } from "@/lib/server/supabase-admin";
import { ensureSupabaseAccount } from "@/lib/supabase/ensure-account";
import { NextResponse } from "next/server";

/**
 * OAuth callback. Stores encrypted access token via service role.
 * Requires table shopify_connections (migration add-shopify-connections-v1.sql).
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const params = url.searchParams;

  if (!verifyShopifyHmac(params)) {
    return NextResponse.redirect(new URL("/outils/shopify?shopify=hmac_invalid", url.origin));
  }

  const shop = normalizeShopDomain(params.get("shop") ?? "");
  const code = params.get("code")?.trim() ?? "";
  const state = params.get("state")?.trim() ?? "";
  if (!shop || !code || !state) {
    return NextResponse.redirect(new URL("/outils/shopify?shopify=missing_params", url.origin));
  }

  const context = await accountContext();
  if (context.kind !== "supabase") {
    return NextResponse.redirect(new URL("/connexion?next=/outils/shopify", url.origin));
  }

  const verified = verifyOAuthState(state, context.authUser.id);
  if (!verified) {
    return NextResponse.redirect(new URL("/outils/shopify?shopify=state_invalid", url.origin));
  }

  const loaded = await ensureSupabaseAccount(context.supabase, context.authUser);
  if ("error" in loaded) {
    return NextResponse.redirect(new URL("/outils/shopify?shopify=account_unavailable", url.origin));
  }
  const toolGate = gateShopifyToolCall({
    plan: loaded.account.plan,
    isAdmin: loaded.account.isAdmin,
  });
  if (toolGate) {
    return NextResponse.redirect(new URL("/outils/shopify?shopify=unavailable", url.origin));
  }

  const exchanged = await exchangeShopifyCode({ shop, code });
  if (!exchanged.ok) {
    return NextResponse.redirect(new URL("/outils/shopify?shopify=token_exchange_failed", url.origin));
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.redirect(new URL("/outils/shopify?shopify=admin_unavailable", url.origin));
  }

  const listed = await listMembershipsForUser(admin, context.authUser.id);
  if (!listed.ok) {
    return NextResponse.redirect(new URL("/outils/shopify?shopify=membership_unavailable", url.origin));
  }
  const membership = listed.memberships.find(
    (row) => row.organizationId === verified.organizationId && row.accessible && !row.suspended,
  );
  if (!membership || (membership.role !== "owner" && membership.role !== "admin")) {
    return NextResponse.redirect(new URL("/outils/shopify?shopify=org_forbidden", url.origin));
  }

  let ciphertext: string;
  try {
    ciphertext = encryptSecret(exchanged.accessToken);
  } catch {
    return NextResponse.redirect(new URL("/outils/shopify?shopify=encryption_failed", url.origin));
  }

  // Revoke previous active connection for same shop/org then insert
  await admin
    .from("shopify_connections")
    .update({ revoked_at: new Date().toISOString() })
    .eq("organization_id", verified.organizationId)
    .eq("shop_domain", shop)
    .is("revoked_at", null);

  const { error } = await admin.from("shopify_connections").insert({
    organization_id: verified.organizationId,
    shop_domain: shop,
    access_token_ciphertext: ciphertext,
    scope: exchanged.scope,
    connected_by: context.authUser.id,
  });

  if (error) {
    // Table may be missing until migration applied
    return NextResponse.redirect(
      new URL(
        `/outils/shopify?shopify=persist_failed&detail=${encodeURIComponent(error.code ?? "db")}`,
        url.origin,
      ),
    );
  }

  return NextResponse.redirect(new URL("/outils/shopify?shopify=connected", url.origin));
}
