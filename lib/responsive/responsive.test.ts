import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");

function read(rel: string) {
  return readFileSync(join(root, rel), "utf8");
}

test("globals — overflow-x clip + safe-area + touch targets", () => {
  const css = read("app/globals.css");
  assert.match(css, /overflow-x:\s*clip/);
  assert.match(css, /safe-area-inset/);
  assert.match(css, /\.chip\s*\{/);
  assert.match(css, /min-height:\s*2\.75rem/);
  assert.match(css, /body\.nav-open/);
  assert.match(css, /@media \(hover: hover\)/);
});

test("layout — viewport mobile-friendly", () => {
  const layout = read("app/layout.tsx");
  assert.match(layout, /export const viewport/);
  assert.match(layout, /device-width/);
  assert.match(layout, /viewportFit:\s*"cover"/);
});

test("app-shell — menu mobile avec fermeture et cibles tactiles", () => {
  const shell = read("components/app-shell.tsx");
  assert.match(shell, /nav-open/);
  assert.match(shell, /Escape/);
  assert.match(shell, /min-h-11/);
  assert.match(shell, /md:hidden/);
  assert.match(shell, /translate-x-full/);
});

test("dashboard — actions empilées sur mobile", () => {
  const page = read("app/dashboard/page.tsx");
  assert.match(page, /mobile-actions/);
  assert.match(page, /w-full sm:w-auto/);
});

test("créations — actions en chips tactiles", () => {
  const page = read("app/creations/page.tsx");
  assert.match(page, /className=\{`chip/);
  assert.match(page, /grid grid-cols-2 gap-2/);
});

test("calendrier & avis — chips et actions pleine largeur mobile", () => {
  const calendar = read("components/calendar/calendar-workspace.tsx");
  const avis = read("components/avis/avis-workspace.tsx");
  assert.match(calendar, /chip-active/);
  assert.match(calendar, /mobile-actions/);
  assert.match(avis, /className="chip/);
  assert.match(avis, /page-title/);
});
