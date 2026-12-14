import { createEstablishment, listEstablishments } from "@/lib/server/org";
import { withBusinessOrg } from "@/lib/server/org-route";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const ctx = await withBusinessOrg("establishments.read");
  if ("error" in ctx) return ctx.error;
  const includeArchived = new URL(request.url).searchParams.get("archived") === "1";
  const listed = await listEstablishments(ctx.admin, ctx.membership.organizationId, includeArchived);
  if (!listed.ok) {
    return NextResponse.json({ error: listed.error }, { status: 500 });
  }
  return NextResponse.json({ establishments: listed.establishments });
}

export async function POST(request: Request) {
  const ctx = await withBusinessOrg("establishments.write");
  if ("error" in ctx) return ctx.error;
  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name : "";
  const created = await createEstablishment(ctx.admin, ctx.membership.organizationId, {
    name,
    address: typeof body?.address === "string" ? body.address : "",
    postalCode: typeof body?.postalCode === "string" ? body.postalCode : "",
    city: typeof body?.city === "string" ? body.city : "",
    phone: typeof body?.phone === "string" ? body.phone : "",
    email: typeof body?.email === "string" ? body.email : "",
    description: typeof body?.description === "string" ? body.description : "",
    commercialInfo: typeof body?.commercialInfo === "string" ? body.commercialInfo : "",
    sector: typeof body?.sector === "string" ? body.sector : "",
    brandPrimary: typeof body?.brandPrimary === "string" ? body.brandPrimary : "#0f172a",
    brandSecondary: typeof body?.brandSecondary === "string" ? body.brandSecondary : "#38bdf8",
  });
  if (!created.ok) {
    return NextResponse.json({ error: created.error }, { status: created.status });
  }
  return NextResponse.json({ establishment: created.establishment });
}
