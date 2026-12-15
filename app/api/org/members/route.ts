import type { OrgRole } from "@/lib/org/limits";
import { listMembers } from "@/lib/server/org";
import { withBusinessOrg } from "@/lib/server/org-route";
import { NextResponse } from "next/server";

export async function GET() {
  const ctx = await withBusinessOrg("members.read");
  if ("error" in ctx) return ctx.error;
  const listed = await listMembers(ctx.admin, ctx.membership.organizationId);
  if (!listed.ok) {
    return NextResponse.json({ error: listed.error }, { status: 500 });
  }
  return NextResponse.json({ members: listed.members });
}

export async function PATCH(request: Request) {
  const ctx = await withBusinessOrg("members.manage");
  if ("error" in ctx) return ctx.error;
  const body = await request.json().catch(() => null);
  const userId = typeof body?.userId === "string" ? body.userId : "";
  const role = body?.role as OrgRole | undefined;
  if (!userId || !role) {
    return NextResponse.json({ error: "Membre ou rôle manquant." }, { status: 400 });
  }
  if (role === "owner") {
    return NextResponse.json({ error: "Transfert de propriété non supporté dans cette version." }, { status: 400 });
  }
  if (!["admin", "editor", "viewer"].includes(role)) {
    return NextResponse.json({ error: "Rôle invalide." }, { status: 400 });
  }
  if (userId === ctx.authUser.id) {
    return NextResponse.json(
      { error: "Vous ne pouvez pas modifier votre propre rôle." },
      { status: 403 },
    );
  }
  if (userId === ctx.membership.billingUserId) {
    return NextResponse.json({ error: "Le rôle du propriétaire ne peut pas être modifié." }, { status: 403 });
  }
  if (role === "admin" && ctx.membership.role !== "owner") {
    return NextResponse.json({ error: "Seul le propriétaire peut nommer un administrateur." }, { status: 403 });
  }

  const { data: target } = await ctx.admin
    .from("organization_members")
    .select("role")
    .eq("organization_id", ctx.membership.organizationId)
    .eq("user_id", userId)
    .maybeSingle();
  if (!target) {
    return NextResponse.json({ error: "Membre introuvable." }, { status: 404 });
  }
  if (target.role === "owner") {
    return NextResponse.json({ error: "Le rôle du propriétaire ne peut pas être modifié." }, { status: 403 });
  }
  // Admin cannot demote/change another admin — owner only.
  if (target.role === "admin" && ctx.membership.role !== "owner") {
    return NextResponse.json(
      { error: "Seul le propriétaire peut modifier le rôle d'un administrateur." },
      { status: 403 },
    );
  }

  const { error } = await ctx.admin
    .from("organization_members")
    .update({ role })
    .eq("organization_id", ctx.membership.organizationId)
    .eq("user_id", userId)
    .neq("role", "owner");
  if (error) {
    return NextResponse.json({ error: "Modification du rôle impossible." }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request) {
  const ctx = await withBusinessOrg("members.manage");
  if ("error" in ctx) return ctx.error;
  const body = await request.json().catch(() => null);
  const userId = typeof body?.userId === "string" ? body.userId : "";
  if (!userId) {
    return NextResponse.json({ error: "Membre manquant." }, { status: 400 });
  }
  if (userId === ctx.membership.billingUserId) {
    return NextResponse.json({ error: "Le propriétaire ne peut pas être retiré." }, { status: 403 });
  }

  const { data: target } = await ctx.admin
    .from("organization_members")
    .select("role")
    .eq("organization_id", ctx.membership.organizationId)
    .eq("user_id", userId)
    .maybeSingle();
  if (!target) {
    return NextResponse.json({ error: "Membre introuvable." }, { status: 404 });
  }
  if (target.role === "admin" && ctx.membership.role !== "owner") {
    return NextResponse.json(
      { error: "Seul le propriétaire peut retirer un administrateur." },
      { status: 403 },
    );
  }

  const { error } = await ctx.admin
    .from("organization_members")
    .delete()
    .eq("organization_id", ctx.membership.organizationId)
    .eq("user_id", userId)
    .neq("role", "owner");
  if (error) {
    return NextResponse.json({ error: "Retrait impossible." }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
