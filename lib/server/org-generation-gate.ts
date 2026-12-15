import "server-only";
import type { Account } from "@/lib/account";
import type { OrgRole } from "@/lib/org/limits";
import { assertCanGenerateWithOrgRole } from "@/lib/server/establishment-context";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getMembershipForUser } from "@/lib/server/org";

/**
 * Fail-closed generation gate for org members.
 * - Viewer (or any role below editor) → 403
 * - Membership exists but admin client missing → 503 (do not fall back to personal quotas)
 * - No membership → allow (solo account path)
 */
export async function gateOrgGeneration(input: {
  adminClient: SupabaseClient | null;
  userId: string;
  account: Pick<Account, "organization">;
  establishmentRole?: OrgRole | null;
}): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const accountRole = input.account.organization?.role ?? null;
  const roleGateAccount = assertCanGenerateWithOrgRole(accountRole);
  if (!roleGateAccount.ok) return roleGateAccount;

  if (input.establishmentRole !== undefined) {
    const roleGateEst = assertCanGenerateWithOrgRole(input.establishmentRole);
    if (!roleGateEst.ok) return roleGateEst;
  }

  if (!input.adminClient) {
    // Without admin we cannot verify membership. If account overlay already
    // knows an organization, refuse generation rather than bypassing role checks.
    if (input.account.organization) {
      return {
        ok: false,
        status: 503,
        error: "Organisation indisponible : vérifiez la configuration serveur (client administratif).",
      };
    }
    return { ok: true };
  }

  const membership = await getMembershipForUser(input.adminClient, input.userId);
  if (!membership) return { ok: true };
  return assertCanGenerateWithOrgRole(membership.role);
}
