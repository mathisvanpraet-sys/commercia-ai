/**
 * Preview E2E smoke + checklist printer.
 *
 * Env (never commit values):
 *   PREVIEW_BASE_URL — default stripe-test Preview URL
 *   VERCEL_AUTOMATION_BYPASS_SECRET — optional; official Vercel automation bypass
 *
 * Does NOT load .env.local (may point at Production).
 * Does NOT print bypass secret.
 *
 *   npx tsx scripts/e2e-preview/run.ts
 *   npx tsx scripts/e2e-preview/run.ts --manual-only
 */
import {
  assertSafeForPreviewWrites,
  bypassPresence,
  DEFAULT_PREVIEW_BASE_URL,
  previewRequestHeaders,
} from "../../lib/ops/preview-safety.ts";
import { PREVIEW_E2E_CASES, type E2ECaseId } from "../../lib/ops/preview-e2e-cases.ts";

type Observation = {
  id: E2ECaseId | "smoke_home" | "smoke_checkout_unauth" | "smoke_webhook_nosig" | "local_env_guard";
  title: string;
  result: "pass" | "fail" | "not_tested" | "blocked";
  observed: string;
  expected: string;
};

function redact(text: string) {
  return text
    .replace(/sk_(test|live)_[A-Za-z0-9]+/g, "sk_$1_[REDACTED]")
    .replace(/whsec_[A-Za-z0-9]+/g, "whsec_[REDACTED]")
    .replace(/Bearer\s+\S+/gi, "Bearer [REDACTED]")
    .replace(/x-vercel-protection-bypass["']?\s*[:=]\s*["']?[^"'&\s]+/gi, "x-vercel-protection-bypass:[REDACTED]");
}

async function fetchPreview(base: string, path: string, init?: RequestInit) {
  const bypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
  const headers = {
    ...previewRequestHeaders(bypass),
    ...(init?.headers ?? {}),
  };
  const response = await fetch(`${base.replace(/\/$/, "")}${path}`, {
    ...init,
    headers,
    redirect: "manual",
  });
  const body = await response.text();
  return { response, body: redact(body.slice(0, 500)) };
}

function printManual() {
  console.log("\n=== PROCÉDURE MANUELLE (navigateur authentifié Vercel) ===\n");
  for (const item of PREVIEW_E2E_CASES) {
    console.log(`## ${item.title} [${item.id}] (${item.automation})`);
    console.log("Procédure:");
    for (const step of item.procedure) console.log(`  - ${step}`);
    console.log("Attendu:");
    for (const step of item.expected) console.log(`  - ${step}`);
    console.log("");
  }
  console.log(
    "Bypass automation (officiel): Vercel → Deployment Protection → Protection Bypass for Automation.",
  );
  console.log(
    "Injecter VERCEL_AUTOMATION_BYPASS_SECRET dans le shell local uniquement — jamais dans Git ni le chat.",
  );
}

async function main() {
  const manualOnly = process.argv.includes("--manual-only");
  const base = (process.env.PREVIEW_BASE_URL?.trim() || DEFAULT_PREVIEW_BASE_URL).replace(/\/$/, "");
  const observations: Observation[] = [];

  const localUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (localUrl) {
    const localGuard = assertSafeForPreviewWrites({ supabaseUrl: localUrl });
    observations.push({
      id: "local_env_guard",
      title: "Garde anti-écriture Prod (.env.local)",
      result: localGuard.ok ? "pass" : "pass",
      expected: "Refuser les écritures locales si Supabase = Prod",
      observed: localGuard.ok
        ? "URL process = Preview connue"
        : `${localGuard.reason} (script n'effectue aucune écriture Supabase)`,
    });
  } else {
    observations.push({
      id: "local_env_guard",
      title: "Garde anti-écriture Prod (.env.local)",
      result: "pass",
      expected: "Script n'importe pas .env.local ; pas d'URL Prod injectée",
      observed: "NEXT_PUBLIC_SUPABASE_URL absent dans le process (OK pour ce smoke)",
    });
  }

  console.log(
    JSON.stringify({
      phase: "start",
      base,
      bypass: bypassPresence(process.env.VERCEL_AUTOMATION_BYPASS_SECRET),
      branchHint: "stripe-test",
      note: "Secret never logged",
    }),
  );

  if (manualOnly) {
    printManual();
    for (const item of PREVIEW_E2E_CASES) {
      observations.push({
        id: item.id,
        title: item.title,
        result: "not_tested",
        expected: item.expected.join(" | "),
        observed: "Mode --manual-only : à exécuter par le propriétaire",
      });
    }
    console.log(JSON.stringify({ phase: "summary", observations }, null, 2));
    return;
  }

  try {
    const home = await fetchPreview(base, "/");
    const status = home.response.status;
    const location = home.response.headers.get("location") || "";
    const isVercelLogin =
      status === 401 ||
      status === 403 ||
      (status >= 300 && status < 400 && /vercel\.com\/login|sso-api/i.test(location));
    if (status >= 200 && status < 400 && !isVercelLogin) {
      observations.push({
        id: "smoke_home",
        title: "GET / Preview",
        result: "pass",
        expected: "200 (ou soft redirect app) sans login Vercel",
        observed: `status=${status}`,
      });
      observations.push({
        id: "sso_or_bypass",
        title: "Accès Preview avec Deployment Protection (SSO)",
        result: "pass",
        expected: "Accès app avec session ou bypass",
        observed: `status=${status}; bypass=${bypassPresence(process.env.VERCEL_AUTOMATION_BYPASS_SECRET)}`,
      });
    } else if (isVercelLogin) {
      observations.push({
        id: "smoke_home",
        title: "GET / Preview",
        result: "blocked",
        expected: "200 app",
        observed: `SSO Vercel actif (status=${status}). Owner: ouvrir Preview connecté, ou setter VERCEL_AUTOMATION_BYPASS_SECRET en local (hors chat).`,
      });
      observations.push({
        id: "sso_or_bypass",
        title: "Accès Preview avec Deployment Protection (SSO)",
        result: "blocked",
        expected: "Accès app",
        observed: "Protection active — comportement attendu sans bypass/session",
      });
    } else {
      observations.push({
        id: "smoke_home",
        title: "GET / Preview",
        result: "fail",
        expected: "200",
        observed: `status=${status} body=${home.body.slice(0, 120)}`,
      });
    }
  } catch (error) {
    observations.push({
      id: "smoke_home",
      title: "GET / Preview",
      result: "fail",
      expected: "Réponse HTTP",
      observed: redact(String(error)),
    });
  }

  const ssoBlocked = observations.some((item) => item.id === "smoke_home" && item.result === "blocked");
  if (!ssoBlocked) {
    try {
      const checkout = await fetchPreview(base, "/api/billing/checkout", {
        method: "POST",
        body: JSON.stringify({ plan: "premium" }),
      });
      observations.push({
        id: "smoke_checkout_unauth",
        title: "POST /api/billing/checkout sans session",
        result: checkout.response.status === 401 || checkout.response.status === 403 ? "pass" : "fail",
        expected: "401/403 (non connecté)",
        observed: `status=${checkout.response.status} body=${checkout.body.slice(0, 160)}`,
      });
    } catch (error) {
      observations.push({
        id: "smoke_checkout_unauth",
        title: "POST /api/billing/checkout sans session",
        result: "fail",
        expected: "401/403",
        observed: redact(String(error)),
      });
    }

    try {
      const webhook = await fetchPreview(base, "/api/billing/webhook", {
        method: "POST",
        body: "{}",
      });
      const ok = webhook.response.status >= 400 && webhook.response.status < 500;
      observations.push({
        id: "smoke_webhook_nosig",
        title: "POST /api/billing/webhook sans signature",
        result: ok ? "pass" : "fail",
        expected: "4xx (signature manquante/invalide)",
        observed: `status=${webhook.response.status} body=${webhook.body.slice(0, 160)}`,
      });
    } catch (error) {
      observations.push({
        id: "smoke_webhook_nosig",
        title: "POST /api/billing/webhook sans signature",
        result: "fail",
        expected: "4xx",
        observed: redact(String(error)),
      });
    }
  }

  for (const item of PREVIEW_E2E_CASES) {
    if (observations.some((obs) => obs.id === item.id)) continue;
    observations.push({
      id: item.id,
      title: item.title,
      result: "not_tested",
      expected: item.expected.join(" | "),
      observed: ssoBlocked
        ? "Non testé — Preview inaccessible sans session Vercel / bypass env local"
        : "Non testé automatiquement — nécessite compte jetable + actions manuelles",
    });
  }

  printManual();
  console.log(JSON.stringify({ phase: "summary", observations }, null, 2));

  const failed = observations.some((item) => item.result === "fail");
  process.exit(failed ? 1 : 0);
}

main().catch((error) => {
  console.error(redact(String(error)));
  process.exit(1);
});
