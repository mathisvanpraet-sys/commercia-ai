import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function read(rel: string) {
  return readFileSync(join(root, rel), "utf8");
}

const PAGES = [
  "app/mentions-legales/page.tsx",
  "app/confidentialite/page.tsx",
  "app/cookies/page.tsx",
  "app/conditions/page.tsx",
  "app/cgv/page.tsx",
];

test("legal drafts use À COMPLÉTER and never invent a SIRET or address", () => {
  const layout = read("components/legal-page.tsx");
  assert.match(layout, /Non publié \/ non opposable/);
  assert.match(layout, /À COMPLÉTER/);

  for (const page of PAGES) {
    const src = read(page);
    assert.match(src, /LegalTodo/);
    assert.match(src, /robots:\s*\{\s*index:\s*false/);
    assert.doesNotMatch(src, /\b\d{14}\b/);
    assert.doesNotMatch(src, /SIRET\s*:\s*\d/);
    assert.doesNotMatch(src, /validé juridiquement|document opposable publié/i);
  }

  assert.match(read("app/conditions/page.tsx"), /Conditions générales d'utilisation/);
  assert.match(read("app/cgv/page.tsx"), /Conditions générales de vente/);
});
