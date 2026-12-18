/**
 * Apply French Auth e-mail templates on Supabase Preview ONLY.
 * Never targets Production. Never prints secrets or full HTML.
 *
 * Modes:
 *   npx tsx scripts/apply-preview-auth-email-templates.mjs --read
 *   npx tsx scripts/apply-preview-auth-email-templates.mjs
 */
import { existsSync, readFileSync } from "node:fs";
import { AUTH_EMAIL_TEMPLATES } from "../lib/auth/email-templates.ts";

const PREVIEW_REF = "livffvwtlwlyrfqetbwz";
const PROD_REF = "syptbvgoahwbhxqotmdr";
const readOnly = process.argv.includes("--read");

function loadEnvFile(path) {
  if (!existsSync(path)) return {};
  const env = {};
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!m) continue;
    env[m[1]] = m[2].replace(/^"|"$/g, "").trim();
  }
  return env;
}

const runtime = loadEnvFile("preview-runtime.vars");
const token = (process.env.SUPABASE_ACCESS_TOKEN || runtime.SUPABASE_ACCESS_TOKEN || "").trim();

function summarize(config) {
  const confirmation = String(config?.mailer_templates_confirmation_content ?? "");
  const recovery = String(config?.mailer_templates_recovery_content ?? "");
  const emailChange = String(config?.mailer_templates_email_change_content ?? "");
  const passwordChanged = String(
    config?.mailer_templates_password_changed_notification_content ??
      config?.mailer_templates_password_changed_content ??
      "",
  );
  return {
    confirmation_subject: config?.mailer_subjects_confirmation ?? null,
    recovery_subject: config?.mailer_subjects_recovery ?? null,
    email_change_subject: config?.mailer_subjects_email_change ?? null,
    password_changed_subject:
      config?.mailer_subjects_password_changed_notification ??
      config?.mailer_subjects_password_changed ??
      null,
    confirmation_fr: /Confirmez votre inscription/.test(confirmation),
    recovery_fr: /Réinitialiser votre mot de passe/.test(recovery),
    email_change_fr: /Confirmez votre nouvelle adresse/.test(emailChange),
    password_changed_fr: /Mot de passe modifié/.test(passwordChanged),
    confirmation_has_url: confirmation.includes("{{ .ConfirmationURL }}"),
    recovery_has_url: recovery.includes("{{ .ConfirmationURL }}"),
    smtp_custom: config?.smtp_host ? true : Boolean(config?.external_email_enabled),
  };
}

if (PREVIEW_REF === PROD_REF) {
  console.log(JSON.stringify({ ok: false, error: "refused_production_ref" }));
  process.exit(1);
}

if (!token) {
  console.log(
    JSON.stringify({
      ok: false,
      error: "missing_SUPABASE_ACCESS_TOKEN",
      previewRef: PREVIEW_REF,
      hint: "Set a Management API token in the shell or preview-runtime.vars. Never paste it in chat.",
    }),
  );
  process.exit(2);
}

const base = `https://api.supabase.com/v1/projects/${PREVIEW_REF}/config/auth`;

async function getConfig() {
  const res = await fetch(base, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, ok: res.ok, json };
}

const before = await getConfig();
if (!before.ok) {
  console.log(
    JSON.stringify({
      ok: false,
      step: "read_before",
      status: before.status,
      error: before.json?.message || before.json?.error || "read_failed",
    }),
  );
  process.exit(1);
}

if (readOnly) {
  console.log(JSON.stringify({ ok: true, mode: "read", projectRef: PREVIEW_REF, recorded: summarize(before.json) }, null, 2));
  process.exit(0);
}

const patchBody = {
  mailer_subjects_confirmation: AUTH_EMAIL_TEMPLATES.confirmation.subject,
  mailer_templates_confirmation_content: AUTH_EMAIL_TEMPLATES.confirmation.html,
  mailer_subjects_recovery: AUTH_EMAIL_TEMPLATES.recovery.subject,
  mailer_templates_recovery_content: AUTH_EMAIL_TEMPLATES.recovery.html,
  mailer_subjects_email_change: AUTH_EMAIL_TEMPLATES.emailChange.subject,
  mailer_templates_email_change_content: AUTH_EMAIL_TEMPLATES.emailChange.html,
  mailer_subjects_invite: AUTH_EMAIL_TEMPLATES.invite.subject,
  mailer_templates_invite_content: AUTH_EMAIL_TEMPLATES.invite.html,
  mailer_subjects_magic_link: AUTH_EMAIL_TEMPLATES.magicLink.subject,
  mailer_templates_magic_link_content: AUTH_EMAIL_TEMPLATES.magicLink.html,
  mailer_subjects_reauthentication: AUTH_EMAIL_TEMPLATES.reauthentication.subject,
  mailer_templates_reauthentication_content: AUTH_EMAIL_TEMPLATES.reauthentication.html,
};

if ("mailer_templates_password_changed_notification_content" in (before.json || {})) {
  patchBody.mailer_notifications_password_changed_enabled = true;
  patchBody.mailer_subjects_password_changed_notification = AUTH_EMAIL_TEMPLATES.passwordChanged.subject;
  patchBody.mailer_templates_password_changed_notification_content = AUTH_EMAIL_TEMPLATES.passwordChanged.html;
}

const patchRes = await fetch(base, {
  method: "PATCH",
  headers: {
    Authorization: `Bearer ${token}`,
    Accept: "application/json",
    "Content-Type": "application/json",
  },
  body: JSON.stringify(patchBody),
});
const patchJson = await patchRes.json().catch(() => null);
if (!patchRes.ok) {
  console.log(
    JSON.stringify({
      ok: false,
      step: "patch",
      status: patchRes.status,
      error: patchJson?.message || patchJson?.error || "patch_failed",
      before: summarize(before.json),
    }),
  );
  process.exit(1);
}

const after = await getConfig();
const afterSummary = summarize(after.json);
const verified =
  after.ok &&
  afterSummary.confirmation_fr &&
  afterSummary.recovery_fr &&
  afterSummary.confirmation_has_url &&
  afterSummary.recovery_has_url;

console.log(
  JSON.stringify(
    {
      ok: verified,
      mode: "apply",
      projectRef: PREVIEW_REF,
      productionTouched: false,
      emailsSent: false,
      before: summarize(before.json),
      after: afterSummary,
    },
    null,
    2,
  ),
);
process.exit(verified ? 0 : 1);
