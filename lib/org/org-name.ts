/** SQL check on organizations/establishments: char_length(trim(name)) between 2 and 120 */
export function sanitizeOrgDisplayName(...parts: Array<string | null | undefined>) {
  for (const part of parts) {
    const trimmed = (part ?? "").trim().slice(0, 120);
    if (trimmed.length >= 2) return trimmed;
  }
  return "Mon organisation";
}
