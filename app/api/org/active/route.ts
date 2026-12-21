import {
  ACTIVE_ORGANIZATION_COOKIE,
  parseRequestedOrganizationId,
  resolveActiveMembership,
} from "@/lib/org/active-membership";
import { accountContext } from "@/lib/server/account-source";
import { activeOrganizationCookieOptions } from "@/lib/server/active-organization";
import { listMembershipsForUser } from "@/lib/server/org";
import { createSupabaseAdminClient } from "@/lib/server/supabase-admin";
import { ensureSupabaseAccount } from "@/lib/supabase/ensure-account";
import { NextResponse } from "next/server";

/**
 * Persist the active organization only after server-side membership verification.
 * A browser-supplied id never grants access by itself.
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
  const requested = parseRequestedOrganizationId(
    body && typeof body === "object" ? (body as { organizationId?: unknown }).organizationId : null,
  );
  if (!requested) {
    return NextResponse.json(
      { error: "Identifiant d'organisation invalide.", code: "organization_id_invalid" },
      { status: 403 },
    );
  }

  const listed = await listMembershipsForUser(admin, context.authUser.id);
  if (!listed.ok) {
    return NextResponse.json({ error: listed.error, code: listed.code }, { status: listed.status });
  }

  const resolved = resolveActiveMembership({
    memberships: listed.memberships,
    requestedOrganizationId: requested,
    requestedOrganizationIdPresent: true,
  });
  if (!resolved.ok) {
    if ("none" in resolved && resolved.none) {
      const denied = NextResponse.json(
        { error: "Aucune organisation associée à ce compte." },
        { status: 404 },
      );
      denied.cookies.delete(ACTIVE_ORGANIZATION_COOKIE);
      return denied;
    }
    const denied = NextResponse.json(
      {
        error: resolved.error,
        code: resolved.code,
        organizations: resolved.organizations,
      },
      { status: resolved.status },
    );
    denied.cookies.delete(ACTIVE_ORGANIZATION_COOKIE);
    return denied;
  }

  const response = NextResponse.json({
    ok: true,
    organization: {
      id: resolved.membership.organizationId,
      name: resolved.membership.orgName,
      role: resolved.membership.role,
      billingUserId: resolved.membership.billingUserId,
    },
  });
  response.cookies.set(
    ACTIVE_ORGANIZATION_COOKIE,
    resolved.membership.organizationId,
    activeOrganizationCookieOptions(),
  );
  return response;
}
