import { withBusinessOrg } from "@/lib/server/org-route";
import { gateShopifyToolCall } from "@/lib/server/shopify-tool-gate";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const ctx = await withBusinessOrg("establishments.write");
  if ("error" in ctx) return ctx.error;
  const toolGate = gateShopifyToolCall({
    plan: ctx.account.plan,
    isAdmin: ctx.account.isAdmin,
  });
  if (toolGate) return toolGate;
  if (ctx.membership.role !== "owner" && ctx.membership.role !== "admin") {
    return NextResponse.json({ error: "Permission insuffisante." }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const connectionId = typeof body?.connectionId === "string" ? body.connectionId : "";
  if (!connectionId) {
    return NextResponse.json({ error: "Connexion manquante." }, { status: 400 });
  }

  const { error } = await ctx.admin
    .from("shopify_connections")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", connectionId)
    .eq("organization_id", ctx.membership.organizationId)
    .is("revoked_at", null);

  if (error) {
    return NextResponse.json({ error: "Déconnexion impossible." }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
