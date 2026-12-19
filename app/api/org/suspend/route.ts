import { parseRequestedOrganizationId } from "@/lib/org/active-membership";
import { accountContext } from "@/lib/server/account-source";
import { setOrganizationSuspended } from "@/lib/server/org";
import { createSupabaseAdminClient } from "@/lib/server/supabase-admin";
import { ensureSupabaseAccount } from "@/lib/supabase/ensure-account";
import { NextResponse } from "next/server";

/**
 * Owner-only suspend/restore. A suspended org must remain restorable by its owner.
 * This route is prepared; do not invoke it against real Preview data in this mission.
 */
export async function POST(request: Request) {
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

  const body = await request.json().catch(() => null);
  const organizationId = parseRequestedOrganizationId(
    body && typeof body === "object" ? (body as { organizationId?: unknown }).organizationId : null,
  );
  const suspended =
    body && typeof body === "object" ? (body as { suspended?: unknown }).suspended : undefined;
  if (!organizationId || typeof suspended !== "boolean") {
    return NextResponse.json(
      { error: "Organisation ou état de suspension invalide.", code: "organization_id_invalid" },
      { status: 403 },
    );
  }

  const result = await setOrganizationSuspended(admin, {
    organizationId,
    userId: context.authUser.id,
    suspended,
  });
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error, code: "code" in result ? result.code : undefined },
      { status: result.status },
    );
  }
  return NextResponse.json({ ok: true, organizationId, suspended: result.suspended });
}
