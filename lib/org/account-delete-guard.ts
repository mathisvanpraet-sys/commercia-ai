import type { SupabaseClient } from "@supabase/supabase-js";
import {
  isMissingOrganizationMembersRelation,
  isMissingOrganizationsRelation,
} from "./membership-lookup.ts";

export type AccountDeleteGuardResult =
  | { ok: true }
  | { ok: false; status: number; error: string };

const ORG_READ_FAILED: AccountDeleteGuardResult = {
  ok: false,
  status: 503,
  error: "Lecture de l'organisation impossible.",
};

const MEMBERS_READ_FAILED: AccountDeleteGuardResult = {
  ok: false,
  status: 503,
  error: "Lecture des appartenances organisation impossible.",
};

const MEMBERS_DELETE_FAILED: AccountDeleteGuardResult = {
  ok: false,
  status: 503,
  error: "Impossible de retirer les appartenances organisation avant suppression.",
};

/**
 * Account delete: refuse when this user is billing owner of an org that still has
 * other members (would orphan collaborators / shared quotas).
 * Organization and membership read errors are never ignored.
 * Missing Wave A tables are treated as a solo account with no membership.
 */
export async function assertAccountDeleteAllowed(
  admin: SupabaseClient,
  userId: string,
): Promise<AccountDeleteGuardResult> {
  const owned = await admin
    .from("organizations")
    .select("id, name")
    .eq("billing_user_id", userId);

  if (owned.error) {
    if (!isMissingOrganizationsRelation(owned.error)) return ORG_READ_FAILED;
  } else {
    for (const org of owned.data ?? []) {
      const members = await admin
        .from("organization_members")
        .select("user_id", { count: "exact", head: true })
        .eq("organization_id", org.id);
      if (members.error) {
        if (!isMissingOrganizationMembersRelation(members.error)) return MEMBERS_READ_FAILED;
        continue;
      }
      if ((members.count ?? 0) > 1) {
        return {
          ok: false,
          status: 409,
          error:
            "Impossible de supprimer ce compte : retirez d'abord les collaborateurs de votre organisation Business (Équipe).",
        };
      }
    }
  }

  const removed = await admin.from("organization_members").delete().eq("user_id", userId);
  if (removed.error && !isMissingOrganizationMembersRelation(removed.error)) {
    return MEMBERS_DELETE_FAILED;
  }

  return { ok: true };
}
