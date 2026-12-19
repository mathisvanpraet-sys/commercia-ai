/**
 * Render Auth e-mail templates locally. Never sends mail. Never prints secrets.
 *   npx tsx scripts/render-auth-email-templates.mjs
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AUTH_EMAIL_TEMPLATES } from "../lib/auth/email-templates.ts";

const OUT = join(tmpdir(), "cmai-auth-email-preview");
mkdirSync(OUT, { recursive: true });

const confirmationUrl = "https://preview.example.test/auth/recuperation?token=demo-preview";
const rendered = {};

for (const [id, template] of Object.entries(AUTH_EMAIL_TEMPLATES)) {
  const html = template.html
    .replaceAll("{{ .ConfirmationURL }}", confirmationUrl)
    .replaceAll("{{ .Token }}", "482913")
    .replaceAll("{{ .NewEmail }}", "nouveau@example.test");
  const subject = template.subject.replaceAll("{{ .Token }}", "482913");
  const file = join(OUT, `${id}.html`);
  writeFileSync(file, html, "utf8");
  rendered[id] = {
    subject,
    file,
    hasFrench: /Bonjour|Confirmez|Réinitialiser|mot de passe/i.test(html + template.subject),
    leftoverPlaceholder: /\{\{ \./.test(html),
    hasViewport: /viewport/.test(html),
  };
}

const ok = Object.values(rendered).every((item) => item.hasFrench && !item.leftoverPlaceholder && item.hasViewport);
console.log(JSON.stringify({ ok, sent: false, outDir: OUT, templates: rendered }, null, 2));
process.exit(ok ? 0 : 1);
