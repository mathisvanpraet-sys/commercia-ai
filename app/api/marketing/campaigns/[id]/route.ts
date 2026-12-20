import { BUSINESS_ORG_LIMITS } from "@/lib/org/limits";
import { withBusinessOrg } from "@/lib/server/org-route";
import { NextResponse } from "next/server";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Params) {
  const ctx = await withBusinessOrg("campaigns.write");
  if ("error" in ctx) return ctx.error;
  const { id } = await params;
  const body = await request.json().catch(() => null);
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof body?.name === "string") patch.name = body.name.trim().slice(0, 160);
  if (typeof body?.objective === "string") patch.objective = body.objective.slice(0, 500);
  if (typeof body?.description === "string") patch.description = body.description.slice(0, 4000);
  if (typeof body?.status === "string") {
    const allowed = new Set(["draft", "to_prepare", "scheduled", "in_progress", "completed", "archived"]);
    if (!allowed.has(body.status)) {
      return NextResponse.json({ error: "Statut de campagne invalide." }, { status: 400 });
    }
    patch.status = body.status;
  }
  if (body?.establishmentId === null) patch.establishment_id = null;
  if (typeof body?.establishmentId === "string") {
    const { data: est } = await ctx.admin
      .from("establishments")
      .select("id")
      .eq("id", body.establishmentId)
      .eq("organization_id", ctx.membership.organizationId)
      .is("archived_at", null)
      .maybeSingle();
    if (!est) {
      return NextResponse.json({ error: "Établissement invalide pour cette organisation." }, { status: 400 });
    }
    patch.establishment_id = body.establishmentId;
  }
  if (typeof body?.startsOn === "string" || body?.startsOn === null) patch.starts_on = body.startsOn;
  if (typeof body?.endsOn === "string" || body?.endsOn === null) patch.ends_on = body.endsOn;

  const { data, error } = await ctx.admin
    .from("org_campaigns")
    .update(patch)
    .eq("id", id)
    .eq("organization_id", ctx.membership.organizationId)
    .select("*")
    .maybeSingle();
  if (error || !data) {
    return NextResponse.json({ error: "Mise à jour impossible." }, { status: 400 });
  }
  return NextResponse.json({ ok: true, campaign: data });
}

export async function POST(request: Request, { params }: Params) {
  // Duplicate
  const ctx = await withBusinessOrg("campaigns.write");
  if ("error" in ctx) return ctx.error;
  const { id } = await params;
  const body = await request.json().catch(() => null);
  if (body?.action !== "duplicate") {
    return NextResponse.json({ error: "Action inconnue." }, { status: 400 });
  }

  const { data: source } = await ctx.admin
    .from("org_campaigns")
    .select("*")
    .eq("id", id)
    .eq("organization_id", ctx.membership.organizationId)
    .maybeSingle();
  if (!source) {
    return NextResponse.json({ error: "Campagne introuvable." }, { status: 404 });
  }

  const { count, error: countError } = await ctx.admin
    .from("org_campaigns")
    .select("*", { count: "exact", head: true })
    .eq("organization_id", ctx.membership.organizationId)
    .neq("status", "archived");
  if (countError || count == null) {
    return NextResponse.json({ error: "Lecture des campagnes impossible." }, { status: 503 });
  }
  if (count >= BUSINESS_ORG_LIMITS.maxCampaignsActive) {
    return NextResponse.json(
      { error: `Limite de ${BUSINESS_ORG_LIMITS.maxCampaignsActive} campagnes actives atteinte.` },
      { status: 403 },
    );
  }

  const { data: copy, error } = await ctx.admin
    .from("org_campaigns")
    .insert({
      organization_id: source.organization_id,
      establishment_id: source.establishment_id,
      name: `${source.name} (copie)`.slice(0, 160),
      objective: source.objective,
      description: source.description,
      status: "draft",
      starts_on: source.starts_on,
      ends_on: source.ends_on,
      created_by: ctx.authUser.id,
    })
    .select("*")
    .single();
  if (error || !copy) {
    return NextResponse.json({ error: "Duplication impossible." }, { status: 500 });
  }
  return NextResponse.json({ campaign: copy });
}

export async function DELETE(_request: Request, { params }: Params) {
  const ctx = await withBusinessOrg("campaigns.write");
  if ("error" in ctx) return ctx.error;
  const { id } = await params;
  const { error } = await ctx.admin
    .from("org_campaigns")
    .update({ status: "archived", updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("organization_id", ctx.membership.organizationId);
  if (error) {
    return NextResponse.json({ error: "Archivage impossible." }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
