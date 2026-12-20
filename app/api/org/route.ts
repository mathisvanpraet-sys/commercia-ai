import { BUSINESS_ORG_LIMITS } from "@/lib/org/limits";
import { withBusinessOrg } from "@/lib/server/org-route";
import { listEstablishments, listMembers } from "@/lib/server/org";
import { NextResponse } from "next/server";

export async function GET() {
  const ctx = await withBusinessOrg("org.read");
  if ("error" in ctx) return ctx.error;

  const [members, establishments] = await Promise.all([
    listMembers(ctx.admin, ctx.membership.organizationId),
    listEstablishments(ctx.admin, ctx.membership.organizationId, true),
  ]);

  if (!members.ok) {
    return NextResponse.json({ error: "Lecture des membres impossible." }, { status: 500 });
  }
  if (!establishments.ok) {
    return NextResponse.json({ error: "Lecture des établissements impossible." }, { status: 500 });
  }

  return NextResponse.json({
    organization: {
      id: ctx.membership.organizationId,
      name: ctx.membership.orgName,
      billingUserId: ctx.membership.billingUserId,
      role: ctx.membership.role,
    },
    limits: BUSINESS_ORG_LIMITS,
    members: members.members,
    establishments: establishments.establishments,
    quotasShared: true,
    quotasNote:
      "Les quotas IA Business sont partagés au niveau de l'organisation (compte facturé = propriétaire).",
  });
}
