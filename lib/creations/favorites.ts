const KEY = "commercia.creationFavorites.v1";

export function readFavoriteIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === "string");
  } catch {
    return [];
  }
}

export function writeFavoriteIds(ids: string[]) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(KEY, JSON.stringify([...new Set(ids)]));
}

export function toggleFavoriteId(id: string) {
  const current = readFavoriteIds();
  const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
  writeFavoriteIds(next);
  return next;
}
