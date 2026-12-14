/** Client-side active establishment preference (Business). */
export const ACTIVE_ESTABLISHMENT_KEY = "commercia_active_establishment";

export type ActiveEstablishmentSnapshot = {
  id: string;
  name: string;
  city: string;
  sector: string;
  brandPrimary: string;
  brandSecondary: string;
  commercialInfo: string;
};

export function readActiveEstablishment(): ActiveEstablishmentSnapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(ACTIVE_ESTABLISHMENT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveEstablishmentSnapshot;
    if (!parsed?.id || !parsed?.name) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeActiveEstablishment(value: ActiveEstablishmentSnapshot | null) {
  if (typeof window === "undefined") return;
  if (!value) {
    window.localStorage.removeItem(ACTIVE_ESTABLISHMENT_KEY);
    return;
  }
  window.localStorage.setItem(ACTIVE_ESTABLISHMENT_KEY, JSON.stringify(value));
  window.dispatchEvent(new Event("commercia-establishment-changed"));
}
