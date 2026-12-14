import { createCampaign, listCampaigns } from "@/lib/server/org";
import { withBusinessOrg } from "@/lib/server/org-route";
import { NextResponse } from "next/server";

export async function GET() {
  const ctx = await withBusinessOrg("campaigns.read");
  if ("error" in ctx) return ctx.error;
  const listed = await listCampaigns(ctx.admin, ctx.membership.organizationId);
  if (!listed.ok) {
    return NextResponse.json({ error: listed.error }, { status: 500 });
  }
  const campaigns = listed.campaigns;
  const stats = {
    total: campaigns.length,
    inProgress: campaigns.filter((c) => c.status === "in_progress").length,
    completed: campaigns.filter((c) => c.status === "completed").length,
    scheduled: campaigns.filter((c) => c.status === "scheduled").length,
    draft: campaigns.filter((c) => c.status === "draft" || c.status === "to_prepare").length,
    salesPerformance: null as null,
    salesNote: "Données non disponibles",
  };
  return NextResponse.json({ campaigns, stats });
}

export async function POST(request: Request) {
  const ctx = await withBusinessOrg("campaigns.write");
  if ("error" in ctx) return ctx.error;
  const body = await request.json().catch(() => null);
  const created = await createCampaign(ctx.admin, {
    organizationId: ctx.membership.organizationId,
    userId: ctx.authUser.id,
    name: typeof body?.name === "string" ? body.name : "",
    objective: typeof body?.objective === "string" ? body.objective : "",
    description: typeof body?.description === "string" ? body.description : "",
    establishmentId: typeof body?.establishmentId === "string" ? body.establishmentId : null,
    startsOn: typeof body?.startsOn === "string" ? body.startsOn : null,
    endsOn: typeof body?.endsOn === "string" ? body.endsOn : null,
    status: body?.status,
  });
  if (!created.ok) {
    return NextResponse.json({ error: created.error }, { status: created.status });
  }
  return NextResponse.json({ campaign: created.campaign });
}
