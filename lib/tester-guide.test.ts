import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

test("merchant tester guide covers the ten required sections", () => {
  const page = readFileSync(join(root, "app/guide/page.tsx"), "utf8");
  const doc = readFileSync(join(root, "docs/testers/guide-accueil.md"), "utf8");
  for (const src of [page, doc]) {
    assert.match(src, /Présentation/);
    assert.match(src, /Fonctionnement/);
    assert.match(src, /compte/i);
    assert.match(src, /Free/);
    assert.match(src, /Premium/);
    assert.match(src, /Pro/);
    assert.match(src, /Business/);
    assert.match(src, /indisponible/i);
    assert.match(src, /simulation/i);
    assert.match(src, /bug/i);
    assert.match(src, /suggestion/i);
    assert.match(src, /avis/i);
    assert.match(src, /Shopify/);
    assert.match(src, /Vidéos IA/);
    assert.match(src, /développement/i);
  }
  assert.match(page, /\/retours/);
});
