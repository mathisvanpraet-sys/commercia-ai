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

function looksLikeMissingRelation(code: string, text: string): boolean {
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    text.includes("does not exist") ||
    text.includes("could not find the table") ||
    text.includes("schema cache")
  );
}

/**
 * True only when PostgREST/Postgres reports that `relation` is absent.
 * Bare 42P01/PGRST205 without the relation name stay false so callers fail closed.
 */
export function isMissingNamedRelation(
  error: QueryError | null | undefined,
  relation: string,
): boolean {
  if (!error) return false;
  const name = relation.trim().toLowerCase();
  if (!name) return false;
  const code = (error.code ?? "").trim().toUpperCase();
  const text = queryErrorText(error);
  if (isDeniedLookup(error, text)) return false;
  if (code === "42703") return false;
  if (!text.includes(name)) return false;
  return looksLikeMissingRelation(code, text);
}
