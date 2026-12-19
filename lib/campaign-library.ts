import {
  EMPTY_CAMPAIGN_BRIEF,
  normalizeCampaignBrief,
  type CampaignBrief,
} from "./campaign-brief.ts";

export const CAMPAIGN_LIBRARY_PREFIX = "commercia-campaign-library:";

export type SavedCampaign = CampaignBrief & {
  id: string;
  updatedAt: string;
  source: "device" | "business";
  orgCampaignId?: string;
};

export type CampaignStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

export function campaignLibraryKey(owner: string) {
  return `${CAMPAIGN_LIBRARY_PREFIX}${owner.trim().toLowerCase() || "anonymous"}`;
}

export function parseCampaignLibrary(raw: string | null): SavedCampaign[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => normalizeSavedCampaign(item))
      .filter((item): item is SavedCampaign => Boolean(item))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch {
    return [];
  }
}

export function normalizeSavedCampaign(input: unknown): SavedCampaign | null {
  if (!input || typeof input !== "object") return null;
  const row = input as Record<string, unknown>;
  const brief = normalizeCampaignBrief({
    commerce: typeof row.commerce === "string" ? row.commerce : "",
    produit: typeof row.produit === "string" ? row.produit : "",
    objectif: typeof row.objectif === "string" ? row.objectif : "",
    budget: typeof row.budget === "string" ? row.budget : "",
    periode: typeof row.periode === "string" ? row.periode : "",
    publicCible: typeof row.publicCible === "string" ? row.publicCible : "",
  });
  if (!brief.commerce || !brief.produit || !brief.objectif) return null;
  const id = typeof row.id === "string" && row.id.trim() ? row.id.trim().slice(0, 80) : "";
  if (!id) return null;
  return {
    ...brief,
    id,
    updatedAt: typeof row.updatedAt === "string" ? row.updatedAt : new Date(0).toISOString(),
    source: row.source === "business" ? "business" : "device",
    orgCampaignId:
      typeof row.orgCampaignId === "string" && row.orgCampaignId.trim()
        ? row.orgCampaignId.trim().slice(0, 80)
        : undefined,
  };
}

export function readCampaignLibrary(storage: CampaignStorage, owner: string): SavedCampaign[] {
  return parseCampaignLibrary(storage.getItem(campaignLibraryKey(owner)));
}

export function writeCampaignLibrary(
  storage: CampaignStorage,
  owner: string,
  campaigns: SavedCampaign[],
) {
  storage.setItem(campaignLibraryKey(owner), JSON.stringify(campaigns));
}

export function upsertCampaign(
  campaigns: SavedCampaign[],
  brief: CampaignBrief,
  options?: { id?: string; source?: SavedCampaign["source"]; orgCampaignId?: string; now?: string },
): SavedCampaign[] {
  const normalized = normalizeCampaignBrief(brief);
  const now = options?.now ?? new Date().toISOString();
  const id = options?.id?.trim() || `camp-${now.replace(/[^\d]/g, "").slice(0, 14)}`;
  const next: SavedCampaign = {
    ...normalized,
    id,
    updatedAt: now,
    source: options?.source ?? "device",
    orgCampaignId: options?.orgCampaignId,
  };
  return [next, ...campaigns.filter((item) => item.id !== id)].sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  );
}

export function removeCampaign(campaigns: SavedCampaign[], id: string) {
  return campaigns.filter((item) => item.id !== id);
}

export function campaignFromSaved(saved: SavedCampaign): CampaignBrief {
  return normalizeCampaignBrief(saved);
}

export { EMPTY_CAMPAIGN_BRIEF };
