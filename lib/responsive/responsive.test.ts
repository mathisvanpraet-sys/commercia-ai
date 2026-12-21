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
  assert.match(css, /\.skip-link/);
});

test("layout — viewport mobile-friendly", () => {
  const layout = read("app/layout.tsx");
  assert.match(layout, /export const viewport/);
  assert.match(layout, /device-width/);
  assert.match(layout, /viewportFit:\s*"cover"/);
});

test("skip-link targets main content after chrome", () => {
  const layout = read("app/layout.tsx");
  assert.match(layout, /href="#contenu-principal"/);
  assert.match(layout, /className="skip-link"/);
  // Root must NOT wrap all children — that would include headers/nav in the target.
  assert.doesNotMatch(layout, /id="contenu-principal"\s*>\s*\{children\}/);
  assert.doesNotMatch(layout, /<div id="contenu-principal">\{children\}<\/div>/);

  const shell = read("components/app-shell.tsx");
  assert.match(shell, /<main[\s\S]*id="contenu-principal"/);
  assert.match(shell, /tabIndex=\{-1\}/);
  // Aside/nav stays outside main so skip-link leaves chrome reachable via Tab reverse.
  assert.match(shell, /id="app-navigation"/);

  const legal = read("components/legal-page.tsx");
  assert.match(legal, /id="contenu-principal"/);
  const auth = read("components/auth-shell.tsx");
  assert.match(auth, /id="contenu-principal"/);
  const home = read("app/page.tsx");
  assert.match(home, /<main id="contenu-principal"/);
});

test("app-shell — menu mobile avec fermeture et cibles tactiles", () => {
  const shell = read("components/app-shell.tsx");
  assert.match(shell, /nav-open/);
  assert.match(shell, /Escape/);
  assert.match(shell, /min-h-11/);
  assert.match(shell, /md:hidden/);
  assert.match(shell, /translate-x-full/);
  assert.match(shell, /z-40/);
  assert.match(shell, /z-50/);
  assert.match(shell, /pointer-events-none/);
  assert.match(shell, /Fermer le menu/);
  assert.match(shell, /setOpen\(false\)/);
});

test("marketing-header — Escape ferme le menu mobile", () => {
  const header = read("components/marketing-header.tsx");
  assert.match(header, /nav-open/);
  assert.match(header, /Escape/);
  assert.match(header, /setOpen\(false\)/);
  assert.match(header, /md:hidden/);
  // Avoid header CTA crowding: wrap buttons so .btn-* display doesn't defeat `hidden`.
  assert.match(header, /hidden sm:inline-flex/);
  assert.match(header, /min-\[400px\]:inline-flex/);
  assert.match(header, /\.btn-\* sets display/);
});

test("contact — labels associés et alertes accessibles", () => {
  const page = read("app/contact/page.tsx");
  assert.match(page, /htmlFor="contact-name"/);
  assert.match(page, /htmlFor="contact-email"/);
  assert.match(page, /htmlFor="contact-message"/);
  assert.match(page, /role="alert"/);
  assert.match(page, /role="status"/);
});

test("responsive contracts document target phone widths 375/390/430", () => {
  // Source contracts cover shell/pricing/dashboard patterns used at those widths.
  // Pixel QA on real devices remains a human gate before commercial launch.
  const css = read("app/globals.css");
  assert.match(css, /@media/);
  const shell = read("components/app-shell.tsx");
  assert.match(shell, /md:hidden|md:flex|sm:w-auto|sm:flex-row/);
});

test("pricing — Commencer gratuitement pointe vers /inscription", () => {
  const pricing = read("components/pricing-grid.tsx");
  assert.match(pricing, /href="\/inscription"/);
  assert.match(pricing, /Commencer gratuitement/);
  assert.doesNotMatch(pricing, /plan === "free"[\s\S]*router\.push\("\/dashboard"\)/);
});

test("créations — badge démo distinct", () => {
  const page = read("app/creations/page.tsx");
  assert.match(page, /Démo · 0 crédit/);
  assert.match(page, /\["demo", "Démo"\]/);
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

test("design studio — aperçu et formulaire empilables", () => {
  const src = read("components/studio/design-workspace.tsx");
  assert.match(src, /grid gap-6 lg:grid-cols-/);
  assert.match(src, /flex flex-col gap-3 sm:flex-row/);
  assert.match(src, /Télécharger le PNG/);
});

test("calendrier & avis — chips et actions pleine largeur mobile", () => {
  const calendar = read("components/calendar/calendar-workspace.tsx");
  const avis = read("components/avis/avis-workspace.tsx");
  assert.match(calendar, /chip-active/);
  assert.match(calendar, /mobile-actions/);
  assert.match(avis, /className="chip/);
  assert.match(avis, /page-title/);
});
