type QueryError = {
  code?: string | null;
  message?: string | null;
  details?: string | null;
  hint?: string | null;
};

function queryErrorText(error: QueryError): string {
  return [error.message, error.details, error.hint]
    .filter((part): part is string => typeof part === "string" && part.trim().length > 0)
    .join(" ")
    .toLowerCase();
}

function isDeniedLookup(error: QueryError, text: string): boolean {
  const code = (error.code ?? "").trim().toUpperCase();
  return (
    code === "42501" ||
    code === "PGRST301" ||
    text.includes("permission denied") ||
    text.includes("row-level security") ||
    text.includes("jwt") ||
    text.includes("not authorized") ||
    text.includes("fetch failed") ||
    text.includes("network")
  );
}

function looksLikeMissingRpc(code: string, text: string): boolean {
  return (
    code === "PGRST202" ||
    code === "PGRST205" ||
    code === "42883" ||
    text.includes("could not find the function") ||
    text.includes("could not find the table") ||
    text.includes("does not exist") ||
    text.includes("schema cache")
  );
}

/**
 * True only when PostgREST/Postgres reports that `rpcName` is absent.
 * Bare PGRST202/PGRST205/"could not find" without the function or table name stay false.
 */
export function isMissingNamedRpc(
  error: QueryError | null | undefined,
  rpcName: string,
): boolean {
  if (!error) return false;
  const name = rpcName.trim().toLowerCase();
  if (!name) return false;
  const code = (error.code ?? "").trim().toUpperCase();
  const text = queryErrorText(error);
  if (isDeniedLookup(error, text)) return false;
  if (!text.includes(name)) return false;
  return looksLikeMissingRpc(code, text);
}
