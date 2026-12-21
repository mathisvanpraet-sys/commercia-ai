const KEY = "commercia.creationFavorites.v1";
export const FAVORITES_CHANGED_EVENT = "commercia-favorites-changed";
const EMPTY_FAVORITES: string[] = [];

let snapshotRaw: string | null | undefined;
let snapshotIds: string[] = EMPTY_FAVORITES;

export function readFavoriteIds(): string[] {
  if (typeof window === "undefined") return EMPTY_FAVORITES;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw === snapshotRaw) return snapshotIds;
    snapshotRaw = raw;
    if (!raw) {
      snapshotIds = EMPTY_FAVORITES;
      return snapshotIds;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      snapshotIds = EMPTY_FAVORITES;
      return snapshotIds;
    }
    snapshotIds = parsed.filter((id): id is string => typeof id === "string");
    return snapshotIds;
  } catch {
    return EMPTY_FAVORITES;
  }
}

export function writeFavoriteIds(ids: string[]) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(KEY, JSON.stringify([...new Set(ids)]));
  snapshotRaw = undefined;
  window.dispatchEvent(new Event(FAVORITES_CHANGED_EVENT));
}

export function toggleFavoriteId(id: string) {
  const current = readFavoriteIds();
  const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
  writeFavoriteIds(next);
  return next;
}
