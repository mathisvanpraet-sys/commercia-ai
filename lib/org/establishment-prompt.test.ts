import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mergeEstablishmentIntoFields, toolUsesEstablishmentContext } from "./establishment-prompt.ts";

const establishment = {
  name: "Boulangerie du Port",
  address: "12 quai",
  postalCode: "44000",
  city: "Nantes",
  sector: "Boulangerie",
  description: "Pains au levain",
  commercialInfo: "Ouvert 7j/7",
  brandPrimary: "#7c2d12",
  brandSecondary: "#fbbf24",
};

describe("establishment prompt merge", () => {
  it("fills empty commerce and injects server context", () => {
    const merged = mergeEstablishmentIntoFields({ sujet: "Pain du jour", style: "chaleureux" }, establishment, "instagram");
    assert.equal(merged.commerce, "Boulangerie du Port");
    assert.match(merged.__establishment_context ?? "", /Boulangerie du Port/);
    assert.match(merged.__establishment_context ?? "", /Nantes/);
  });

  it("preserves user-edited commerce", () => {
    const merged = mergeEstablishmentIntoFields(
      { commerce: "Ma boutique custom", sujet: "x", style: "pro" },
      establishment,
      "facebook",
    );
    assert.equal(merged.commerce, "Ma boutique custom");
  });

  it("skips tools without establishment value", () => {
    const merged = mergeEstablishmentIntoFields({}, establishment, "unknown-tool");
    assert.equal(merged.__establishment_context, undefined);
    assert.equal(toolUsesEstablishmentContext("instagram"), true);
    assert.equal(toolUsesEstablishmentContext("unknown-tool"), false);
  });
});
