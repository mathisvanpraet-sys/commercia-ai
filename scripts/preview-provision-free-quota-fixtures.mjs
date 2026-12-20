/**
 * Provision isolated Preview Free fixture users for upcoming quota tests.
 * Preview deployment URL required. Never prints passwords. Does not reuse
 * existing accounts and never bypasses quotas.
 *
 * Usage:
 *   $env:PREVIEW_DEPLOYMENT_URL = "https://….vercel.app"
 *   node scripts/preview-provision-free-quota-fixtures.mjs
 *   node scripts/preview-provision-free-quota-fixtures.mjs verify
 *
 * Creds: %TEMP%/cmai-free-quota-fixtures.json
 */
import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const DEP = (process.env.PREVIEW_DEPLOYMENT_URL || "").trim();
const CREDS_FILE = join(tmpdir(), "cmai-free-quota-fixtures.json");
const PROD_MARKETING = /commercia-ai-one\.vercel\.app|commercia-ai\.com/i;

if (!DEP || PROD_MARKETING.test(DEP) || /syptbvgoahwbhxqotmdr/i.test(DEP)) {
  console.error(JSON.stringify({ ok: false, error: "preview_deployment_required" }));
  process.exit(1);
}

function quoteWin(arg) {
  if (process.platform !== "win32") return arg;
  return /\s/.test(arg) ? `"${arg}"` : arg;
}

function vercelCurl(path, { method = "GET", data, jarPath } = {}) {
  const WORK = mkdtempSync(join(tmpdir(), "free-fix-"));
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
    DEP,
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
  let json = null;
  try {
    json = JSON.parse(body);
  } catch {
    json = null;
  }
  const status = Number(`${res.stdout || ""}`.match(/(?:^|\D)(\d{3})(?:\D|$)/)?.[1] || 0);
  return { status, json };
}

function makeUser(label, stamp) {
  const email = `mathisvanpraet+commercia.quota.${label}.${stamp}@gmail.com`;
  const password = `FxFree9!${stamp.toString(36)}${label}${randomBytes(3).toString("hex")}`;
  const r = vercelCurl("/api/auth/register", {
    method: "POST",
    data: { name: `Quota Free ${label.toUpperCase()}`, email, password, ageConfirmed: true },
  });
  const confirmationRequired = r.json?.confirmationRequired === true;
  const ok = (r.status === 200 || r.status === 201) && (confirmationRequired || Boolean(r.json?.account));
  return {
    ok,
    status: r.status,
    email,
    password,
    confirmationRequired,
    emailVerified: r.json?.account?.emailVerified ?? null,
    error: r.json?.error ?? null,
    debugCode: r.json?.debugCode ?? null,
  };
}

const mode = process.argv[2] || "provision";

function publicAccount(json) {
  const account = json?.account || null;
  if (!account) return null;
  return {
    email: account.email ?? null,
    emailVerified: account.emailVerified ?? null,
    plan: account.plan ?? null,
    textUsed: account.quotas?.text?.used ?? account.used ?? null,
    textLimit: account.quotas?.text?.limit ?? account.limit ?? null,
    textRemaining: account.quotas?.text?.remaining ?? account.remaining ?? null,
  };
}

if (mode === "verify") {
  if (!existsSync(CREDS_FILE)) {
    console.error(JSON.stringify({ ok: false, error: "missing_fixture_creds", credsFile: CREDS_FILE }));
    process.exit(1);
  }
  const creds = JSON.parse(readFileSync(CREDS_FILE, "utf8"));
  const results = {};
  for (const key of ["a", "b"]) {
    const user = creds[key];
    if (!user?.email || !user?.password) {
      results[key] = { ok: false, error: "missing_user" };
      continue;
    }
    const jar = join(tmpdir(), `cmai-free-quota-${key}-jar.txt`);
    writeFileSync(jar, "");
    const login = vercelCurl("/api/auth/login", {
      method: "POST",
      jarPath: jar,
      data: { email: user.email, password: user.password },
    });
    const accountRes = vercelCurl("/api/account", { jarPath: jar });
    const pub = publicAccount(accountRes.json);
    const unused =
      pub &&
      (pub.textUsed === 0 || pub.textUsed === null) &&
      (pub.textRemaining === 5 || pub.textRemaining === null) &&
      (pub.plan === "free" || pub.plan === null);
    results[key] = {
      ok: login.status === 200 && Boolean(login.json?.account) && accountRes.status === 200,
      loginStatus: login.status,
      accountStatus: accountRes.status,
      email: user.email,
      emailVerified: login.json?.account?.emailVerified ?? pub?.emailVerified ?? null,
      plan: pub?.plan ?? login.json?.account?.plan ?? null,
      textUsed: pub?.textUsed,
      textLimit: pub?.textLimit,
      textRemaining: pub?.textRemaining,
      unusedLikely: unused,
      error: login.json?.error ?? accountRes.json?.error ?? null,
    };
  }
  const ok = Boolean(results.a?.ok && results.b?.ok);
  console.log(
    JSON.stringify(
      {
        ok,
        passwordPrinted: false,
        quotasBypassed: false,
        generated: false,
        credsFile: CREDS_FILE,
        a: results.a,
        b: results.b,
      },
      null,
      2,
    ),
  );
  process.exit(ok ? 0 : 1);
}

const stamp = Date.now();
const a = makeUser("a", stamp);
const b = makeUser("b", stamp);

const payload = {
  createdAt: new Date().toISOString(),
  deployment: DEP,
  plan: "free",
  expectedTextQuota: 5,
  a: a.ok
    ? {
        email: a.email,
        password: a.password,
        confirmationRequired: a.confirmationRequired,
        unused: true,
      }
    : null,
  b: b.ok
    ? {
        email: b.email,
        password: b.password,
        confirmationRequired: b.confirmationRequired,
        unused: true,
      }
    : null,
};

if (a.ok || b.ok) {
  writeFileSync(CREDS_FILE, JSON.stringify(payload, null, 2));
}

console.log(
  JSON.stringify(
    {
      ok: a.ok && b.ok,
      credsFile: CREDS_FILE,
      passwordPrinted: false,
      reusedExistingAccounts: false,
      quotasBypassed: false,
      a: {
        ok: a.ok,
        status: a.status,
        email: a.email,
        confirmationRequired: a.confirmationRequired,
        emailVerified: a.emailVerified,
        error: a.error,
        debugCode: a.debugCode,
      },
      b: {
        ok: b.ok,
        status: b.status,
        email: b.email,
        confirmationRequired: b.confirmationRequired,
        emailVerified: b.emailVerified,
        error: b.error,
        debugCode: b.debugCode,
      },
      humanNext:
        a.confirmationRequired || b.confirmationRequired
          ? [
              "Confirmer uniquement ces deux alias internes depuis Gmail.",
              "Ne pas confirmer ni reset des comptes commerçants.",
              "Après confirmation, les quotas Free doivent rester 0/5.",
            ]
          : ["Comptes prêts. Vérifier /api/account usage 0/5 avant les smokes."],
    },
    null,
    2,
  ),
);

process.exit(a.ok && b.ok ? 0 : 1);
