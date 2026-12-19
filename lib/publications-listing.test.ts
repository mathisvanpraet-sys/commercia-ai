import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { getTool, listedTools } from "./catalog.ts";
import { assertToolCallable } from "./billing/plan-access.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

test("publications is listed Free and callable", () => {
  const tool = getTool("publications");
  assert.ok(tool);
  assert.notEqual(tool.listed, false);
  assert.equal(tool.minPlan, "free");
  assert.ok(listedTools().some((t) => t.slug === "publications"));
  assert.equal(assertToolCallable("free", "publications").ok, true);
});

test("publications stays listed and reachable from Social Studio", () => {
  const nav = readFileSync(join(root, "lib/navigation.ts"), "utf8");
  const social = readFileSync(join(root, "components/studio/studio-workspace.tsx"), "utf8");
  assert.doesNotMatch(nav, /toolSlugs:\s*\[[^\]]*["']publications["']/);
  assert.match(social, /\/outils\/publications/);
});

test("tool-workspace only hides unlisted tools as introuvable", () => {
  const src = readFileSync(join(root, "components/tool-workspace.tsx"), "utf8");
  assert.match(src, /tool\.listed === false/);
  assert.match(src, /Outil introuvable/);
  const catalog = readFileSync(join(root, "lib/catalog.ts"), "utf8");
  assert.doesNotMatch(
    catalog,
    /slug:\s*"publications"[\s\S]{0,200}listed:\s*false/,
  );
});
