import assert from "node:assert/strict";
import test from "node:test";
import {
  campaignLibraryKey,
  parseCampaignLibrary,
  readCampaignLibrary,
  removeCampaign,
  upsertCampaign,
  writeCampaignLibrary,
  type CampaignStorage,
} from "./campaign-library.ts";

function memoryStorage(): CampaignStorage {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

const brief = {
  commerce: "Boulangerie du Parc",
  produit: "Tarte citron",
  objectif: "Faire venir ce week-end",
  budget: "80 €",
  periode: "Samedi",
  publicCible: "Quartier",
};

test("campaign library saves, lists and edits a campaign", () => {
  const storage = memoryStorage();
  const owner = "demo@example.com";
  let campaigns = upsertCampaign([], brief, { id: "camp-1", now: "2026-12-18T10:00:00.000Z" });
  writeCampaignLibrary(storage, owner, campaigns);
  const listed = readCampaignLibrary(storage, owner);
  assert.equal(listed.length, 1);
  assert.equal(listed[0]?.produit, "Tarte citron");

  campaigns = upsertCampaign(listed, { ...brief, objectif: "Lancer la semaine" }, {
    id: "camp-1",
    now: "2026-12-18T11:00:00.000Z",
  });
  writeCampaignLibrary(storage, owner, campaigns);
  const edited = readCampaignLibrary(storage, owner);
  assert.equal(edited.length, 1);
  assert.equal(edited[0]?.objectif, "Lancer la semaine");
});

test("campaign library isolates owners and ignores broken rows", () => {
  assert.notEqual(campaignLibraryKey("a@x.test"), campaignLibraryKey("b@x.test"));
  assert.deepEqual(parseCampaignLibrary("{"), []);
  const campaigns = upsertCampaign([], brief, { id: "camp-1", now: "2026-12-18T10:00:00.000Z" });
  assert.equal(removeCampaign(campaigns, "camp-1").length, 0);
});
