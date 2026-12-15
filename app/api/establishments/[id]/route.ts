import { mapEstablishment } from "@/lib/server/org";
import { withBusinessOrg } from "@/lib/server/org-route";
import { NextResponse } from "next/server";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Params) {
  const ctx = await withBusinessOrg("establishments.write");
  if ("error" in ctx) return ctx.error;
  const { id } = await params;
  const body = await request.json().catch(() => null);

  const patch: Record<string, unknown> = {};
  if (typeof body?.name === "string") patch.name = body.name.trim().slice(0, 120);
  if (typeof body?.address === "string") patch.address = body.address.slice(0, 200);
  if (typeof body?.postalCode === "string") patch.postal_code = body.postalCode.slice(0, 20);
  if (typeof body?.city === "string") patch.city = body.city.slice(0, 80);
  if (typeof body?.phone === "string") patch.phone = body.phone.slice(0, 40);
  if (typeof body?.email === "string") patch.email = body.email.slice(0, 120);
  if (typeof body?.description === "string") patch.description = body.description.slice(0, 2000);
  if (typeof body?.commercialInfo === "string") patch.commercial_info = body.commercialInfo.slice(0, 2000);
  if (typeof body?.sector === "string") patch.sector = body.sector.slice(0, 120);
  if (typeof body?.brandPrimary === "string") patch.brand_primary = body.brandPrimary;
  if (typeof body?.brandSecondary === "string") patch.brand_secondary = body.brandSecondary;
  if (typeof body?.logoUrl === "string") patch.logo_url = body.logoUrl.slice(0, 500);

  const setPrimary = body?.isPrimary === true;

  if (Object.keys(patch).length === 0 && !setPrimary) {
    return NextResponse.json({ error: "Aucune modification." }, { status: 400 });
  }

  if (setPrimary) {
    const { data: target } = await ctx.admin
      .from("establishments")
      .select("id, archived_at")
      .eq("id", id)
      .eq("organization_id", ctx.membership.organizationId)
      .maybeSingle();
    if (!target) {
      return NextResponse.json({ error: "Établissement introuvable." }, { status: 404 });
    }
    if (target.archived_at) {
      return NextResponse.json(
        { error: "Impossible de désigner un établissement archivé comme principal." },
        { status: 400 },
      );
    }
    // Clear previous primary then set the new one (app-level; unique index optional via migration).
    await ctx.admin
      .from("establishments")
      .update({ is_primary: false })
      .eq("organization_id", ctx.membership.organizationId)
      .eq("is_primary", true);
    patch.is_primary = true;
  }

  const { data, error } = await ctx.admin
    .from("establishments")
    .update(patch)
    .eq("id", id)
    .eq("organization_id", ctx.membership.organizationId)
    .select("*")
    .maybeSingle();
  if (error || !data) {
    return NextResponse.json({ error: "Mise à jour impossible." }, { status: 400 });
  }
  return NextResponse.json({ ok: true, establishment: mapEstablishment(data) });
}

export async function DELETE(_request: Request, { params }: Params) {
  const ctx = await withBusinessOrg("establishments.write");
  if ("error" in ctx) return ctx.error;
  const { id } = await params;

  const { data: current } = await ctx.admin
    .from("establishments")
    .select("is_primary")
    .eq("id", id)
    .eq("organization_id", ctx.membership.organizationId)
    .maybeSingle();
  if (!current) {
    return NextResponse.json({ error: "Établissement introuvable." }, { status: 404 });
  }
  if (current.is_primary) {
    return NextResponse.json(
      { error: "L'établissement principal ne peut pas être archivé. Désignez un autre principal d'abord." },
      { status: 400 },
    );
  }

  const { error } = await ctx.admin
    .from("establishments")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", id)
    .eq("organization_id", ctx.membership.organizationId);
  if (error) {
    return NextResponse.json({ error: "Archivage impossible." }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
