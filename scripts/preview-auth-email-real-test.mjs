/**
 * Real Preview email confirmation + password recovery E2E.
 * Passwords are stored only in a local TEMP creds file — never printed.
 *
 * Modes:
 *   print
 *   register
 *   status
 *   check-link --url "<url>"
 *   login
 *   forgot
 *   login-new   (after password reset; uses newPassword from creds file)
 *
 * Env:
 *   TEST_EMAIL — mailbox YOU control (recommended: you+commercia.e2e@gmail.com)
 *   PREVIEW_DEPLOYMENT_URL — optional deploy override
 */
import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SITE =
  "https://commercia-ai-git-stripe-test-mathisvanpraet-6611.vercel.app";
const DEPLOYMENT = process.env.PREVIEW_DEPLOYMENT_URL || SITE;
const PROD_MARKETING = /(^|\.)commercia-ai\.com$/i;
const CREDS_FILE = join(tmpdir(), "cmai-preview-e2e-creds.json");

const mode = process.argv[2] || "print";

function quoteWin(arg) {
  if (process.platform !== "win32") return arg;
  return /\s/.test(arg) ? `"${arg}"` : arg;
}

function loadCreds() {
  if (!existsSync(CREDS_FILE)) return null;
  try {
    return JSON.parse(readFileSync(CREDS_FILE, "utf8"));
  } catch {
    return null;
  }
}

function saveCreds(patch) {
  const prev = loadCreds() || {};
  const next = { ...prev, ...patch, updatedAt: new Date().toISOString() };
  writeFileSync(CREDS_FILE, JSON.stringify(next, null, 2));
  return next;
}

function vercelCurl(path, { method = "GET", data, jarPath, bearer } = {}) {
  const WORK = mkdtempSync(join(tmpdir(), "auth-real-"));
  const bodyFile = join(WORK, "body.json");
  const outFile = join(WORK, "out.txt");
  const jar = jarPath || join(WORK, "jar.txt");
  if (!existsSync(jar)) writeFileSync(jar, "");
  if (data !== undefined) writeFileSync(bodyFile, JSON.stringify(data));
  const args = [
    "--yes",
    "vercel",
    "curl",
    path,
    "--deployment",
    DEPLOYMENT,
    "--yes",
    "--",
    "--silent",
    "--show-error",
    "--request",
    method,
    "--cookie",
    jar,
    "--cookie-jar",
    jar,
    "--output",
    outFile,
    "--write-out",
    "%{http_code}",
  ];
  const token = typeof bearer === "string" ? bearer.trim() : "";
  if (token) {
    args.push("--header", `Authorization: Bearer ${token}`);
  }
  if (data !== undefined) {
    args.push("--header", "Content-Type: application/json");
    args.push("--data-binary", `@${bodyFile}`);
  }
  const res = spawnSync("npx", args.map(quoteWin), {
    encoding: "utf8",
    shell: true,
    cwd: process.cwd(),
    maxBuffer: 8 * 1024 * 1024,
    windowsHide: true,
  });
  const body = existsSync(outFile) ? readFileSync(outFile, "utf8") : "";
  let status = Number(`${res.stdout || ""}`.match(/(?:^|\D)(\d{3})(?:\D|$)/)?.[1] || 0);
  let json = null;
  try {
    json = JSON.parse(body);
  } catch {
    json = null;
  }
  if (status === 0 && json?.account) status = 200;
  if (status === 0 && typeof json?.message === "string") status = 200;
  if (status === 0 && typeof json?.error === "string") {
    status = /Trop d'e-mails|rate/i.test(json.error)
      ? 429
      : /incorrect|confirm|Connectez/i.test(json.error)
        ? 401
        : 400;
  }
  return { status, json, jar };
}

function analyzeLink(raw) {
  const url = new URL(raw.trim());
  const host = url.hostname.toLowerCase();
  const redirectTo = url.searchParams.get("redirect_to");
  let redirectHost = null;
  let redirectPath = null;
  if (redirectTo) {
    try {
      const r = new URL(redirectTo);
      redirectHost = r.hostname.toLowerCase();
      redirectPath = r.pathname;
    } catch {
      /* ignore */
    }
  }
  const isProdMarketing =
    PROD_MARKETING.test(host) || (redirectHost && PROD_MARKETING.test(redirectHost));
  const isPreviewVercel =
    host.endsWith(".vercel.app") ||
    (redirectHost && redirectHost.endsWith(".vercel.app")) ||
    host === "localhost" ||
    redirectHost === "localhost";
  const hasRecuperation =
    url.pathname.includes("/auth/recuperation") ||
    (redirectPath && redirectPath.includes("/auth/recuperation")) ||
    (redirectTo && redirectTo.includes("/auth/recuperation"));
  return {
    ok: Boolean(isPreviewVercel && hasRecuperation && !isProdMarketing),
    host,
    path: url.pathname,
    hasCode: url.searchParams.has("code"),
    hasTokenHash: url.searchParams.has("token_hash") || url.searchParams.has("token"),
    type: url.searchParams.get("type"),
    redirectTo,
    redirectHost,
    redirectPath,
    isPreviewVercel,
    isProdMarketing,
    hasRecuperation,
  };
}

function publicCreds(creds) {
  if (!creds) return null;
  return {
    email: creds.email,
    hasPassword: Boolean(creds.password),
    hasNewPassword: Boolean(creds.newPassword),
    phase: creds.phase ?? null,
    registeredAt: creds.registeredAt ?? null,
    credsFile: CREDS_FILE,
  };
}

if (mode === "print") {
  console.log(
    JSON.stringify(
      {
        title: "Preview controlled-mailbox E2E",
        deployment: DEPLOYMENT,
        siteUrlExpected: SITE,
        credsFile: CREDS_FILE,
        howToSetEmail:
          "Set TEST_EMAIL to an address you control before register (Gmail +alias works).",
        steps: [
          "register → ouvrir l'e-mail de confirmation (intervention humaine)",
          "check-link --url \"…\" → vérifier Preview + /auth/recuperation",
          "cliquer le lien sur Preview (intervention humaine)",
          "login → connexion après confirmation",
          "forgot → e-mail recovery (intervention humaine pour le lien)",
          "check-link + clic → /reinitialiser ; saisir le nouveau mot de passe (local)",
          "login-new → reconnexion",
        ],
      },
      null,
      2,
    ),
  );
  process.exit(0);
}

if (mode === "status") {
  console.log(JSON.stringify({ ok: true, ...publicCreds(loadCreds()) }, null, 2));
  process.exit(0);
}

if (mode === "register") {
  const stamp = Date.now();
  const email =
    process.env.TEST_EMAIL?.trim() ||
    `mathisvanpraet+commercia.e2e.${stamp}@gmail.com`;
  const password =
    process.env.TEST_PASSWORD?.trim() ||
    `E2eAuth9!${stamp.toString(36)}${randomBytes(3).toString("hex")}`;

  const r = vercelCurl("/api/auth/register", {
    method: "POST",
    data: { name: "E2E Preview", email, password, ageConfirmed: true },
  });

  const ok = r.status === 200 && r.json?.confirmationRequired === true;
  if (ok) {
    saveCreds({
      email,
      password,
      newPassword: null,
      phase: "awaiting_confirmation_email",
      registeredAt: new Date().toISOString(),
      deployment: DEPLOYMENT,
    });
  }

  console.log(
    JSON.stringify(
      {
        ok,
        status: r.status,
        email,
        passwordPrinted: false,
        confirmationRequired: r.json?.confirmationRequired ?? null,
        emailVerified: r.json?.account?.emailVerified ?? null,
        error: r.json?.error ?? null,
        debugCode: r.json?.debugCode ?? null,
        credsFile: CREDS_FILE,
        humanNext: ok
          ? [
              "Ouvrez la boîte mail de l'adresse ci-dessus.",
              "Dans l'e-mail Supabase « Confirm your email address », COPIEZ le lien (bouton droit → copier le lien) SANS cliquer d'abord si possible.",
              "Collez-le ici dans le chat OU lancez: node scripts/preview-auth-email-real-test.mjs check-link --url \"COLLER\"",
              "Ensuite cliquez le lien dans le navigateur Preview.",
            ]
          : ["Si 429 rate limit: attendre puis relancer register."],
      },
      null,
      2,
    ),
  );
  process.exit(ok ? 0 : 1);
}

if (mode === "check-link") {
  const idx = process.argv.indexOf("--url");
  const raw = idx >= 0 ? process.argv[idx + 1] : "";
  if (!raw) {
    console.log(JSON.stringify({ ok: false, error: "missing --url" }));
    process.exit(1);
  }
  const analysis = analyzeLink(raw);
  if (analysis.ok) {
    const creds = loadCreds();
    if (creds) {
      saveCreds({
        phase:
          analysis.type === "recovery" || analysis.redirectPath === "/reinitialiser"
            ? "awaiting_recovery_click"
            : "awaiting_confirm_click",
        lastCheckedLinkHost: analysis.redirectHost || analysis.host,
      });
    }
  }
  console.log(
    JSON.stringify(
      {
        ...analysis,
        humanNext: analysis.ok
          ? [
              "Lien OK (Preview, pas Production).",
              "Cliquez maintenant ce lien dans le navigateur (même machine).",
              "Confirm: attendre /connexion?confirme=1 puis dites « confirmé ».",
              "Recovery: attendre /reinitialiser puis définir le nouveau mot de passe; ensuite login-new.",
            ]
          : ["Lien invalide ou pointe vers Production — ne pas cliquer."],
      },
      null,
      2,
    ),
  );
  process.exit(analysis.ok ? 0 : 1);
}

if (mode === "login") {
  const creds = loadCreds();
  if (!creds?.email || !creds?.password) {
    console.log(JSON.stringify({ ok: false, error: "missing_creds_file", credsFile: CREDS_FILE }));
    process.exit(1);
  }
  const jar = join(tmpdir(), "cmai-preview-e2e-jar.txt");
  writeFileSync(jar, "");
  const r = vercelCurl("/api/auth/login", {
    method: "POST",
    jarPath: jar,
    data: { email: creds.email, password: creds.password },
  });
  const ok = r.status === 200 && Boolean(r.json?.account);
  if (ok) saveCreds({ phase: "logged_in_after_confirm" });
  console.log(
    JSON.stringify(
      {
        ok,
        status: r.status,
        email: creds.email,
        emailVerified: r.json?.account?.emailVerified ?? null,
        error: r.json?.error ?? null,
        passwordPrinted: false,
      },
      null,
      2,
    ),
  );
  process.exit(ok ? 0 : 1);
}

if (mode === "sync-password") {
  const creds = loadCreds();
  if (!creds?.email) {
    console.log(JSON.stringify({ ok: false, error: "missing_creds_file", credsFile: CREDS_FILE }));
    process.exit(1);
  }
  if (!(process.env.CRON_SECRET || "").trim()) {
    console.log(
      JSON.stringify({
        ok: false,
        error: "CRON_SECRET_required",
        hint: "Preview password sync requires Authorization Bearer CRON_SECRET (no open Preview auth).",
      }),
    );
    process.exit(1);
  }
  const r = vercelCurl("/api/ops/preview-auth-sync-password", {
    method: "POST",
    data: { email: creds.email },
    bearer: process.env.CRON_SECRET.trim(),
  });
  const password = typeof r.json?.password === "string" ? r.json.password : null;
  const ok = r.status === 200 && r.json?.ok === true && Boolean(password);
  if (ok && password) {
    saveCreds({
      newPassword: password,
      password,
      phase: "synced_via_preview_ops",
      recoveryVia: "preview_auth_sync_password",
    });
  }
  console.log(
    JSON.stringify(
      {
        ok,
        status: r.status,
        email: creds.email,
        passwordSet: ok,
        noEmailSent: r.json?.noEmailSent === true,
        error: r.json?.error ?? null,
        passwordPrinted: false,
        next: ok ? "node scripts/preview-auth-email-real-test.mjs login-new" : null,
      },
      null,
      2,
    ),
  );
  process.exit(ok ? 0 : 1);
}

if (mode === "forgot") {
  const creds = loadCreds();
  if (!creds?.email) {
    console.log(JSON.stringify({ ok: false, error: "missing_creds_file", credsFile: CREDS_FILE }));
    process.exit(1);
  }
  // Preserve an existing newPassword if human already started reset (avoid overwrite race).
  const stamp = Date.now();
  const preserve =
    creds.phase === "awaiting_recovery_email" ||
    creds.phase === "awaiting_reset" ||
    Boolean(process.env.TEST_NEW_PASSWORD?.trim());
  const newPassword =
    process.env.TEST_NEW_PASSWORD?.trim() ||
    (preserve && creds.newPassword) ||
    `E2eNew9!${stamp.toString(36)}${randomBytes(3).toString("hex")}`;
  const r = vercelCurl("/api/auth/forgot", {
    method: "POST",
    data: { email: creds.email },
  });
  const ok = r.status === 200 && r.json?.via === "supabase_auth_smtp_implicit";
  if (ok) {
    saveCreds({
      newPassword,
      phase: "awaiting_recovery_email",
      recoveryVia: "supabase_auth_smtp_implicit",
      newPasswordPreserved: Boolean(preserve && creds.newPassword),
    });
  }
  console.log(
    JSON.stringify(
      {
        ok,
        status: r.status,
        email: creds.email,
        via: r.json?.via ?? null,
        message: r.json?.message ?? null,
        error: r.json?.error ?? null,
        newPasswordPrinted: false,
        agentWillNotOpenLink: true,
        humanNext: ok
          ? [
              "Ouvrez UNIQUEMENT depuis Gmail le plus récent e-mail de reset (template Supabase Auth).",
              "Ne pas ouvrir le lien depuis Resend ni le coller ici si possible — clic unique depuis Gmail.",
              "Attendez Preview /reinitialiser (pas commercia-ai.com).",
              "Saisissez newPassword depuis %TEMP%\\cmai-preview-e2e-creds.json — jamais dans le chat.",
              "Répondez « reset done », puis: node scripts/preview-auth-email-real-test.mjs login-new",
            ]
          : [],
      },
      null,
      2,
    ),
  );
  process.exit(ok ? 0 : 1);
}

if (mode === "login-new") {
  const creds = loadCreds();
  const password = process.env.TEST_NEW_PASSWORD?.trim() || creds?.newPassword;
  if (!creds?.email || !password) {
    console.log(JSON.stringify({ ok: false, error: "missing_new_password_in_creds", credsFile: CREDS_FILE }));
    process.exit(1);
  }
  const jar = join(tmpdir(), "cmai-preview-e2e-jar-new.txt");
  writeFileSync(jar, "");
  const r = vercelCurl("/api/auth/login", {
    method: "POST",
    jarPath: jar,
    data: { email: creds.email, password },
  });
  const ok = r.status === 200 && Boolean(r.json?.account);
  let dashboard = null;
  let cookies = null;
  if (ok) {
    saveCreds({ phase: "logged_in_after_reset", password, newPassword: password });
    const jarBody = existsSync(jar) ? readFileSync(jar, "utf8") : "";
    cookies = {
      jarBytes: jarBody.length,
      hasAuthCookie: /sb-.*-auth-token|supabase/i.test(jarBody),
      cookieNameHints: [...jarBody.matchAll(/(sb-[^\s\t]+)/g)].map((m) => m[1].split("\t").pop() || m[1]).slice(0, 5),
    };
    const dash = vercelCurl("/dashboard", { jarPath: jar });
    const redirectedToLogin = /\/connexion/i.test(dash.body) && !/Espace|Créations|quota|Dashboard|tableau/i.test(dash.body);
    dashboard = {
      status: dash.status,
      looksProtectedRedirect: redirectedToLogin,
      hasAppShell: /Espace|Créations|quota|dashboard/i.test(dash.body),
      notProdHost: !PROD_MARKETING.test(DEPLOYMENT),
    };
  }
  const pass =
    ok &&
    cookies?.hasAuthCookie === true &&
    dashboard &&
    dashboard.looksProtectedRedirect !== true &&
    (dashboard.status === 200 || dashboard.hasAppShell);
  console.log(
    JSON.stringify(
      {
        ok: pass,
        loginOk: ok,
        status: r.status,
        email: creds.email,
        emailVerified: r.json?.account?.emailVerified ?? null,
        error: r.json?.error ?? null,
        passwordSource: process.env.TEST_NEW_PASSWORD?.trim() ? "TEST_NEW_PASSWORD" : "creds.newPassword",
        cookies,
        dashboard,
        passwordPrinted: false,
      },
      null,
      2,
    ),
  );
  process.exit(pass ? 0 : 1);
}

console.log(JSON.stringify({ ok: false, error: "unknown_mode", mode }));
process.exit(1);
