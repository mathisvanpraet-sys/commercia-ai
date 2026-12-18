import { isKnownPreviewSupabaseUrl } from "@/lib/ops/preview-safety";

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
