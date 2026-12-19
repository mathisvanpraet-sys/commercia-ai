import { parseRequestedOrganizationId } from "../org/active-membership.ts";
import { isKnownPreviewSupabaseUrl } from "../ops/preview-safety.ts";

/**
 * Attach p_establishment_id for record_generation* RPCs.
 *
 * - Production (Wave A, 4-arg only): omit unless establishment is set.
 * - Preview (rg4 + rg5 overloads): always pass the 5th arg (null ok) so PostgREST
 *   can select the 5-arg overload — omitting is ambiguous and fails saves.
 */
export function attachEstablishmentRpcArg(
  rpcArgs: Record<string, unknown>,
  establishmentId: string | null | undefined,
  options?: { forcePreview?: boolean },
) {
  if (establishmentId) {
    rpcArgs.p_establishment_id = establishmentId;
    return;
  }
  const preview =
    options?.forcePreview === true
      ? true
      : options?.forcePreview === false
        ? false
        : isKnownPreviewSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL) ||
          isKnownPreviewSupabaseUrl(process.env.SUPABASE_URL);
  if (preview) {
    rpcArgs.p_establishment_id = null;
  }
}

/** Flag stays off until a separate human validation. Never treat other values as enabled. */
export function isOrgActiveBillingRpcEnabled(options?: { forceEnabled?: boolean }) {
  if (options?.forceEnabled === true) return true;
  if (options?.forceEnabled === false) return false;
  return process.env.ORG_ACTIVE_BILLING_RPC === "1";
}

/**
 * Attach p_organization_id for record_generation* RPCs.
 * The id must already be the server-resolved active membership.
 * Sent only after add-org-active-billing-v1.sql AND ORG_ACTIVE_BILLING_RPC=1.
 * Until then, 5-arg overloads stay in use and extra named args cannot break Preview.
 * Browser-supplied identifiers are never accepted here.
 */
export function attachOrganizationRpcArg(
  rpcArgs: Record<string, unknown>,
  organizationId: string | null | undefined,
  options?: { forcePreview?: boolean; forceEnabled?: boolean },
) {
  if (!isOrgActiveBillingRpcEnabled(options)) return;

  if (organizationId) {
    const parsed = parseRequestedOrganizationId(organizationId);
    if (!parsed) {
      throw new Error("organization id must be a server-resolved UUID");
    }
    rpcArgs.p_organization_id = parsed;
  } else {
    rpcArgs.p_organization_id = null;
  }

  if (!("p_establishment_id" in rpcArgs)) {
    const preview =
      options?.forcePreview === true
        ? true
        : options?.forcePreview === false
          ? false
          : isKnownPreviewSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL) ||
            isKnownPreviewSupabaseUrl(process.env.SUPABASE_URL);
    if (preview || organizationId) {
      rpcArgs.p_establishment_id = null;
    }
  }
}

/** Attach establishment + server-resolved organization together. */
export function attachRecordRpcScope(
  rpcArgs: Record<string, unknown>,
  scope: {
    establishmentId?: string | null;
    organizationId?: string | null;
  },
  options?: { forcePreview?: boolean; forceEnabled?: boolean },
) {
  attachEstablishmentRpcArg(rpcArgs, scope.establishmentId, options);
  attachOrganizationRpcArg(rpcArgs, scope.organizationId, options);
}
