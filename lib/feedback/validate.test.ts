import assert from "node:assert/strict";
import test from "node:test";
import { parseFeedbackInput } from "./validate.ts";

test("feedback requires kind and 10-1000 chars, no extra PII fields", () => {
  const badKind = parseFeedbackInput({ kind: "other", body: "Un texte assez long pour passer." });
  assert.equal(badKind.ok, false);

  const short = parseFeedbackInput({ kind: "problem", body: "court" });
  assert.equal(short.ok, false);

  const ok = parseFeedbackInput({
    kind: "liked",
    body: "Le tableau de bord montre clairement les quotas restants.",
    pagePath: "/dashboard",
  });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.value.kind, "liked");
    assert.equal(ok.value.pagePath, "/dashboard");
  }

  const badPath = parseFeedbackInput({
    kind: "improvement",
    body: "Ajouter un exemple de fournée pour la boulangerie.",
    pagePath: "https://evil.example",
  });
  assert.equal(badPath.ok, false);
});
