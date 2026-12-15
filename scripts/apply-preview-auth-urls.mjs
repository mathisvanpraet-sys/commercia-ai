/**
 * Apply Auth → URL Configuration on Supabase Preview ONLY (livffvwtlwlyrfqetbwz).
 *
 * Requires a Management API token already present in the shell (never printed):
 *   $env:SUPABASE_ACCESS_TOKEN = "<token from https://supabase.com/dashboard/account/tokens>"
 *   node scripts/apply-preview-auth-urls.mjs
 *
 * Modes:
 *   node scripts/apply-preview-auth-urls.mjs          # PATCH then GET verify
 *   node scripts/apply-preview-auth-urls.mjs --read   # GET only
 *
 * Safety:
 * - Hard-coded Preview project ref only
 * - Refuses Production ref
 * - Does not disable Confirm Email (mailer_autoconfirm stays false)
 * - Does not print the access token
 */
const PREVIEW_REF = "livffvwtlwlyrfqetbwz";
const PROD_REF = "syptbvgoahwbhxqotmdr";
const SITE_URL =
  "https://commercia-ai-git-stripe-test-mathisvanpraet-6611.vercel.app";
const REDIRECT_URLS = [
  `${SITE_URL}/auth/recuperation`,
  `${SITE_URL}/auth/recuperation?**`,
  `${SITE_URL}/**`,
  "https://commercia-*-mathisvanpraet-6611.vercel.app/**",
  "http://localhost:3000/auth/recuperation",
  "http://localhost:3000/auth/recuperation?**",
];

const readOnly = process.argv.includes("--read");
const token = (process.env.SUPABASE_ACCESS_TOKEN || "").trim();

function summarize(config) {
  const siteUrl = config?.site_url ?? null;
  const allow = config?.uri_allow_list ?? "";
  const allowList = String(allow)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return {
    site_url: siteUrl,
    uri_allow_list: allowList,
    mailer_autoconfirm: config?.mailer_autoconfirm ?? null,
    confirmEmailEnabled: config?.mailer_autoconfirm === false,
    templates: {
      confirmation_subject: config?.mailer_subjects_confirmation ?? null,
      recovery_subject: config?.mailer_subjects_recovery ?? null,
      confirmation_has_ConfirmationURL: String(
        config?.mailer_templates_confirmation_content ?? "",
      ).includes("{{ .ConfirmationURL }}"),
      recovery_has_ConfirmationURL: String(
        config?.mailer_templates_recovery_content ?? "",
      ).includes("{{ .ConfirmationURL }}"),
      confirmation_content_length: String(
        config?.mailer_templates_confirmation_content ?? "",
      ).length,
      recovery_content_length: String(
        config?.mailer_templates_recovery_content ?? "",
      ).length,
    },
    hasProductionMarketingUrl: allowList.some((u) => /commercia-ai\.com/i.test(u)),
    hasRecuperation: allowList.some((u) => u.includes("/auth/recuperation")),
    siteUrlIsPreviewAlias: siteUrl === SITE_URL,
  };
}

if (!token) {
  console.log(
    JSON.stringify(
      {
        ok: false,
        error: "missing_SUPABASE_ACCESS_TOKEN",
        humanAction:
          "Create a personal access token (Auth config write) at https://supabase.com/dashboard/account/tokens , set SUPABASE_ACCESS_TOKEN in THIS shell only (do not paste it in chat), then re-run this script.",
        previewRef: PREVIEW_REF,
        siteUrlDesired: SITE_URL,
        redirectUrlsDesired: REDIRECT_URLS,
      },
      null,
      2,
    ),
  );
  process.exit(2);
}

if (PREVIEW_REF === PROD_REF) {
  console.log(JSON.stringify({ ok: false, error: "refused_production_ref" }));
  process.exit(1);
}

const base = `https://api.supabase.com/v1/projects/${PREVIEW_REF}/config/auth`;

async function getConfig() {
  const res = await fetch(base, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { _raw: text.slice(0, 200) };
  }
  return { status: res.status, ok: res.ok, json };
}

const before = await getConfig();
if (!before.ok) {
  console.log(
    JSON.stringify(
      {
        ok: false,
        step: "read_before",
        status: before.status,
        error: before.json?.message || before.json?.error || "read_failed",
        hint: "Token may lack auth_config_read / project access for Preview.",
      },
      null,
      2,
    ),
  );
  process.exit(1);
}

const beforeSummary = summarize(before.json);

if (readOnly) {
  console.log(
    JSON.stringify(
      {
        ok: true,
        mode: "read",
        projectRef: PREVIEW_REF,
        recorded: beforeSummary,
      },
      null,
      2,
    ),
  );
  process.exit(0);
}

// Keep Confirm Email ON: mailer_autoconfirm must be false.
const patchBody = {
  site_url: SITE_URL,
  uri_allow_list: REDIRECT_URLS.join(","),
  mailer_autoconfirm: false,
};

const patchRes = await fetch(base, {
  method: "PATCH",
  headers: {
    Authorization: `Bearer ${token}`,
    Accept: "application/json",
    "Content-Type": "application/json",
  },
  body: JSON.stringify(patchBody),
});
const patchText = await patchRes.text();
let patchJson = null;
try {
  patchJson = JSON.parse(patchText);
} catch {
  patchJson = { _raw: patchText.slice(0, 200) };
}

if (!patchRes.ok) {
  console.log(
    JSON.stringify(
      {
        ok: false,
        step: "patch",
        status: patchRes.status,
        error: patchJson?.message || patchJson?.error || "patch_failed",
        before: beforeSummary,
      },
      null,
      2,
    ),
  );
  process.exit(1);
}

const after = await getConfig();
const afterSummary = summarize(after.json);
const verified =
  after.ok &&
  afterSummary.siteUrlIsPreviewAlias &&
  afterSummary.hasRecuperation &&
  !afterSummary.hasProductionMarketingUrl &&
  afterSummary.confirmEmailEnabled === true;

console.log(
  JSON.stringify(
    {
      ok: verified,
      mode: "apply",
      projectRef: PREVIEW_REF,
      patchStatus: patchRes.status,
      before: beforeSummary,
      after: afterSummary,
      desired: { site_url: SITE_URL, uri_allow_list: REDIRECT_URLS, mailer_autoconfirm: false },
      notes: [
        "Production project was never targeted.",
        "Confirm Email forced ON via mailer_autoconfirm=false.",
        "Template bodies were not overwritten; only presence of ConfirmationURL was checked on read-back.",
      ],
    },
    null,
    2,
  ),
);
process.exit(verified ? 0 : 1);
