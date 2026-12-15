import { isShopifyAppConfigured } from "@/lib/integrations/shopify-config";
import { SHOPIFY_INTEGRATION } from "@/lib/integrations/upcoming";
import { withBusinessOrg } from "@/lib/server/org-route";
import { NextResponse } from "next/server";

export async function GET() {
  const ctx = await withBusinessOrg("org.read");
  if ("error" in ctx) return ctx.error;

  const configured = isShopifyAppConfigured();
  const { data, error } = await ctx.admin
    .from("shopify_connections")
    .select("id, shop_domain, scope, created_at, revoked_at")
    .eq("organization_id", ctx.membership.organizationId)
    .is("revoked_at", null)
    .order("created_at", { ascending: false })
    .limit(5);

  const tableMissing =
    Boolean(error?.message?.toLowerCase().includes("does not exist")) ||
    Boolean(error?.code === "42P01") ||
    Boolean(error?.message?.toLowerCase().includes("schema cache"));

  return NextResponse.json({
    appConfigured: configured,
    tableReady: !tableMissing,
    connections: tableMissing
      ? []
      : (data ?? []).map((row) => ({
          id: row.id,
          shopDomain: row.shop_domain,
          scope: row.scope,
          connectedAt: row.created_at,
        })),
    readiness: SHOPIFY_INTEGRATION,
    migrationHint: tableMissing
      ? "Appliquer supabase/add-shopify-connections-v1.sql sur Preview (confirmation requise)."
      : null,
  });
}
