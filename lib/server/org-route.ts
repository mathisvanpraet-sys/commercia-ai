import "server-only";
import type { OrgAction } from "@/lib/org/permissions";
import { accountContext } from "@/lib/server/account-source";
import { readRequestedOrganizationId } from "@/lib/server/active-organization";
import {
  ensureBusinessOrganization,
  listMembershipsForUser,
  requireOrgAction,
  resolveMembershipForUser,
} from "@/lib/server/org";
import { createSupabaseAdminClient } from "@/lib/server/supabase-admin";
import {
  EMAIL_UNVERIFIED_ERROR,
  isEmailVerifiedForPaidAction,
} from "@/lib/server/email-verified";
import { ensureSupabaseAccount } from "@/lib/supabase/ensure-account";
import { NextResponse } from "next/server";

/**
 * Authorize a Business org action.
 * Important: do NOT auto-create an organization for invitees who have no membership yet —
 * that would trap them into a personal org and block invitation accept.
 * Bootstrap (ensureBusinessOrganization) runs only when the user has no membership
 * and holds a Business plan (billing owner path).
 */
export async function withBusinessOrg(action: OrgAction) {
  const context = await accountContext();
  if (context.kind === "none") {
    return { error: NextResponse.json({ error: "Connectez-vous." }, { status: 401 }) };
  }
  if (context.kind === "local") {
    return {
      error: NextResponse.json(
        { error: "Les organisations Business nécessitent un compte Supabase Preview." },
        { status: 400 },
      ),
    };
  }

  const loaded = await ensureSupabaseAccount(context.supabase, context.authUser);
  if ("error" in loaded) {
    return { error: NextResponse.json({ error: loaded.error }, { status: loaded.status }) };
  }
  if (!isEmailVerifiedForPaidAction(loaded.account)) {
    return { error: NextResponse.json({ error: EMAIL_UNVERIFIED_ERROR }, { status: 403 }) };
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return {
      error: NextResponse.json(
        { error: "Organisation indisponible : client administratif non configuré." },
        { status: 503 },
      ),
    };
  }

  const requested = await readRequestedOrganizationId();
  const listed = await listMembershipsForUser(admin, context.authUser.id);
  if (!listed.ok) {
    return {
      error: NextResponse.json(
        { error: listed.error, code: listed.code },
        { status: listed.status },
      ),
    };
  }
  if (listed.memberships.length > 0) {
    const resolved = await resolveMembershipForUser(admin, context.authUser.id, requested);
    if (!resolved.ok) {
      if (!("none" in resolved && resolved.none)) {
        return {
          error: NextResponse.json(
            {
              error: resolved.error,
              code: "code" in resolved ? resolved.code : undefined,
              organizations: "organizations" in resolved ? resolved.organizations : undefined,
            },
            { status: resolved.status },
          ),
        };
      }
    }
  } else {
    const ensured = await ensureBusinessOrganization(admin, {
      userId: context.authUser.id,
      plan: loaded.account.plan,
      displayName: loaded.account.name,
      shopName: loaded.account.shopName,
    });
    if (!ensured.ok) {
      // Non-Business plan trying to bootstrap → keep the Business upsell message (do not mask as invite).
      if (
        ensured.status === 403 &&
        "code" in ensured &&
        ensured.code === "business_plan_required"
      ) {
        return {
          error: NextResponse.json(
            { error: ensured.error, code: ensured.code },
            { status: 403 },
          ),
        };
      }
      // Invitee without membership (or other bootstrap 403) → clear invite-first message, no org created.
      if (ensured.status === 403) {
        return {
          error: NextResponse.json(
            {
              error:
                "Aucune organisation associée. Si vous avez reçu une invitation, acceptez-la d'abord (lien reçu par e-mail).",
              code: "org_membership_required",
            },
            { status: 404 },
          ),
        };
      }
      return {
        error: NextResponse.json(
          {
            error: ensured.error,
            code: "code" in ensured ? ensured.code : undefined,
            diag: "diag" in ensured ? ensured.diag : undefined,
          },
          { status: ensured.status },
        ),
      };
    }
  }

  const authorized = await requireOrgAction(admin, context.authUser.id, action);
  if (!authorized.ok) {
    return {
      error: NextResponse.json(
        { error: authorized.error, code: authorized.code },
        { status: authorized.status },
      ),
    };
  }

  return {
    admin,
    account: loaded.account,
    authUser: context.authUser,
    membership: authorized.membership,
  };
}
