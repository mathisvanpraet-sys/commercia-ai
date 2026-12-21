import { accountContext } from "@/lib/server/account-source";
import { readRequestedOrganizationId } from "@/lib/server/active-organization";
import { listMembershipsForUser, resolveMembershipForUser } from "@/lib/server/org";
import { createSupabaseAdminClient } from "@/lib/server/supabase-admin";
import { ensureSupabaseAccount } from "@/lib/supabase/ensure-account";
import { NextResponse } from "next/server";

/**
 * List verified memberships for the signed-in user.
 * Does not accept a browser organization id as proof of membership.
 */
export async function GET() {
  const context = await accountContext();
  if (context.kind === "none") {
    return NextResponse.json({ error: "Connectez-vous." }, { status: 401 });
  }
  if (context.kind === "local") {
    return NextResponse.json(
      { error: "Les organisations Business nécessitent un compte Supabase Preview." },
      { status: 400 },
    );
  }

  const loaded = await ensureSupabaseAccount(context.supabase, context.authUser);
  if ("error" in loaded) {
    return NextResponse.json({ error: loaded.error }, { status: loaded.status });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { error: "Organisation indisponible : client administratif non configuré." },
      { status: 503 },
    );
  }

  const listed = await listMembershipsForUser(admin, context.authUser.id);
  if (!listed.ok) {
    return NextResponse.json({ error: listed.error, code: listed.code }, { status: listed.status });
  }

  const requested = await readRequestedOrganizationId();
  const resolved = await resolveMembershipForUser(admin, context.authUser.id, requested);
  const memberships = listed.memberships.map((membership) => ({
    id: membership.organizationId,
    name: membership.orgName || "Organisation",
    role: membership.role,
    usable: membership.accessible && !membership.suspended,
    accessible: membership.accessible,
    suspended: membership.suspended,
  }));

  if (!resolved.ok) {
    if ("none" in resolved && resolved.none) {
      return NextResponse.json({
        memberships,
        activeOrganizationId: null,
        selectionRequired: false,
        status: 200,
      });
    }
    return NextResponse.json(
      {
        memberships,
        activeOrganizationId: null,
        selectionRequired: resolved.status === 409,
        code: "code" in resolved ? resolved.code : undefined,
        error: resolved.error,
        organizations: "organizations" in resolved ? resolved.organizations : undefined,
        status: resolved.status,
      },
      { status: resolved.status },
    );
  }

  return NextResponse.json({
    memberships,
    activeOrganizationId: resolved.membership.organizationId,
    selectionRequired: false,
    status: 200,
  });
}
