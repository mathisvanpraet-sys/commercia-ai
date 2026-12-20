import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function read(rel: string) {
  return readFileSync(join(root, rel), "utf8");
}

test("root layout uses a title template that appends Commercia AI", () => {
  const layout = read("app/layout.tsx");
  assert.match(layout, /template:\s*"%s · Commercia AI"/);
});

test("public page titles omit brand suffix (template adds it)", () => {
  const pages = [
    "app/mentions-legales/page.tsx",
    "app/confidentialite/page.tsx",
    "app/conditions/page.tsx",
    "app/cgv/page.tsx",
    "app/cookies/page.tsx",
    "app/guide/page.tsx",
    "app/tarifs/page.tsx",
    "app/aide/page.tsx",
  ];
  for (const page of pages) {
    const src = read(page);
    assert.doesNotMatch(
      src,
      /title:\s*"[^"]*· Commercia AI"/,
      `${page} should not hardcode · Commercia AI in title`,
    );
    assert.doesNotMatch(
      src,
      /title:\s*"[^"]*— Commercia AI"/,
      `${page} should not hardcode — Commercia AI in title`,
    );
  }
});

test("sitemap lists public marketing routes and omits noindex legal drafts", () => {
  const src = read("app/sitemap.ts");
  for (const path of ["/", "/tarifs", "/aide", "/guide", "/contact"]) {
    assert.match(src, new RegExp(`"${path.replace("/", "\\/")}"`));
  }
  for (const path of [
    "/mentions-legales",
    "/confidentialite",
    "/conditions",
    "/cgv",
    "/cookies",
  ]) {
    assert.doesNotMatch(src, new RegExp(`"${path.replace("/", "\\/")}"`));
  }
});

test("outil generateMetadata omits brand suffix", () => {
  const src = read("app/outils/[outil]/page.tsx");
  assert.doesNotMatch(src, /\$\{tool\.menu\} · Commercia AI/);
  assert.doesNotMatch(src, /"Outil · Commercia AI"/);
});
