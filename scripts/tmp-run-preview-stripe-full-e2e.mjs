/**
 * Full Stripe TEST E2E on Preview — no local secrets, no LIVE, no Production.
 * Orchestrates /api/ops/preview-stripe-e2e + auth checkout/portal via vercel curl.
 *
 *   PREVIEW_DEPLOYMENT_URL=https://….vercel.app node scripts/tmp-run-preview-stripe-full-e2e.mjs
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";

const DEPLOYMENT = (
  process.env.PREVIEW_DEPLOYMENT_URL ||
  "https://commercia-8b8fxsdhn-mathisvanpraet-6611.vercel.app"
).replace(/\/$/, "");

const WORK = mkdtempSync(join(tmpdir(), "cmai-stripe-full-e2e-"));
const results = [];

function record(id, ok, detail = {}) {
  results.push({ id, ok: Boolean(ok), ...detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${id}`);
}

function vercelCurl(path, { method = "GET", data, jar } = {}) {
  const bodyFile = join(WORK, `b-${randomBytes(3).toString("hex")}.json`);
  const outFile = join(WORK, `o-${randomBytes(3).toString("hex")}.txt`);
  const headerFile = join(WORK, `h-${randomBytes(3).toString("hex")}.txt`);
  const cookieJar = jar || join(WORK, "anon.txt");
  if (!existsSync(cookieJar)) writeFileSync(cookieJar, "");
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
    "-D",
    headerFile,
    "--request",
    method,
    "--cookie",
    cookieJar,
    "--cookie-jar",
    cookieJar,
    "--output",
    outFile,
  ];
  if (data !== undefined) {
    args.push("--header", "Content-Type:application/json");
    args.push("--data-binary", `@${bodyFile}`);
  }
  spawnSync("npx", args, {
    encoding: "utf8",
    shell: process.platform === "win32",
    cwd: process.cwd(),
    maxBuffer: 8 * 1024 * 1024,
    windowsHide: true,
  });
  const body = existsSync(outFile) ? readFileSync(outFile, "utf8") : "";
  const headers = existsSync(headerFile) ? readFileSync(headerFile, "utf8") : "";
  const statusMatch = [...headers.matchAll(/HTTP\/[\d.]+ (\d{3})/g)];
  let status = statusMatch.length ? Number(statusMatch[statusMatch.length - 1][1]) : 0;
  let json = null;
  try {
    json = JSON.parse(body);
  } catch {
    json = { _raw: body.slice(0, 300) };
  }
  if (status === 0 && json && typeof json === "object") {
    if (json.ok === true || json.url || json.account || json.userId) status = 200;
    else if (typeof json.error === "string" && /Connectez-vous/i.test(json.error)) status = 401;
  }
  return { status, json };
}

function ops(action, data = {}) {
  return vercelCurl("/api/ops/preview-stripe-e2e", {
    method: "POST",
    data: { action, ...data },
  });
}

function sessionIdFromCheckoutUrl(url) {
  const m = String(url || "").match(/(cs_test_[A-Za-z0-9]+)/);
  return m?.[1] || null;
}

const EXPECTED_LIMITS = { free: 5, premium: 80, pro: 300, business: 1000 };

async function main() {
  const ready = vercelCurl("/api/ops/preview-stripe-e2e", { method: "GET" });
  record("00_ops_ready", ready.status === 200 && ready.json?.ok === true, {
    clientReady: ready.json?.clientReady ?? null,
    pricesReady: ready.json?.pricesReady ?? null,
    pricePrefixes: ready.json?.pricePrefixes ?? null,
  });
  if (!ready.json?.ok) {
    console.log(JSON.stringify({ summary: { pass: 0, fail: 1 }, failed: ["00_ops_ready"] }, null, 2));
    process.exit(2);
  }

  const unsigned = vercelCurl("/api/billing/webhook", {
    method: "POST",
    data: { id: "evt_unsigned", type: "customer.subscription.updated", livemode: false },
  });
  record("01_webhook_rejects_unsigned", unsigned.status === 400, {
    status: unsigned.status,
  });

  const checkoutAnon = vercelCurl("/api/billing/checkout", {
    method: "POST",
    data: { plan: "premium" },
  });
  record("01_checkout_requires_auth", checkoutAnon.status === 401, {
    status: checkoutAnon.status,
  });

  const portalAnon = vercelCurl("/api/billing/portal", { method: "POST", data: {} });
  record("01_portal_requires_auth", portalAnon.status === 401, {
    status: portalAnon.status,
  });

  const idem = ops("idempotency_self_test");
  record("02_idempotency_signature", idem.status === 200 && idem.json?.ok === true, {
    signatureOk: idem.json?.signatureOk ?? null,
    first: idem.json?.first ?? null,
    second: idem.json?.second ?? null,
  });

  const httpRound = ops("signed_webhook_http_roundtrip");
  record(
    "02_signed_webhook_http_or_claim_fallback",
    httpRound.status === 200 && httpRound.json?.ok === true,
    {
      httpBlockedByProtection: httpRound.json?.httpBlockedByProtection ?? false,
      first: httpRound.json?.first ?? null,
      second: httpRound.json?.second ?? null,
      claimFirst: httpRound.json?.claimFirst ?? null,
      claimSecond: httpRound.json?.claimSecond ?? null,
    },
  );

  const created = ops("create_user");
  const userId = created.json?.userId || null;
  const email = created.json?.email || null;
  const password = created.json?.password || null;
  record("03_create_user", created.status === 200 && Boolean(userId), {
    emailConfirmed: created.json?.emailConfirmed ?? null,
    initialPlan: created.json?.effectivePlan ?? created.json?.subscription?.plan ?? null,
    textLimit: created.json?.textLimit ?? null,
  });
  if (!userId || !email || !password) {
    finish(2);
    return;
  }

  const jar = join(WORK, "user.txt");
  writeFileSync(jar, "");
  const login = vercelCurl("/api/auth/login", {
    method: "POST",
    data: { email, password },
    jar,
  });
  record("03_login", login.status === 200 && Boolean(login.json?.account), {
    plan: login.json?.account?.plan ?? null,
  });

  // Checkout sessions for each plan (expire not needed — just prove TEST URLs + auth)
  for (const plan of ["premium", "pro", "business"]) {
    const r = vercelCurl("/api/billing/checkout", {
      method: "POST",
      data: { plan },
      jar,
    });
    const url = typeof r.json?.url === "string" ? r.json.url : null;
    const sid = sessionIdFromCheckoutUrl(url);
    record(`04_checkout_${plan}`, r.status === 200 && Boolean(url) && Boolean(sid), {
      status: r.status,
      hasUrl: Boolean(url),
      isTestSession: Boolean(sid),
      host: url
        ? (() => {
            try {
              return new URL(url).hostname;
            } catch {
              return null;
            }
          })()
        : null,
      error: r.json?.error ?? null,
      code: r.json?.code ?? null,
    });
  }

  // Paid Premium via Stripe TEST + sync
  const paid = ops("create_paid_subscription", {
    userId,
    email,
    plan: "premium",
  });
  const customerId = paid.json?.customerId || null;
  const subscriptionId = paid.json?.subscriptionId || null;
  record(
    "05_premium_paid_and_synced",
    paid.status === 200 && paid.json?.ok === true && paid.json?.effectivePlan === "premium",
    {
      subscriptionStatus: paid.json?.subscriptionStatus ?? null,
      livemode: paid.json?.livemode ?? null,
      hasCustomer: paid.json?.subscription?.hasCustomer ?? null,
      effectivePlan: paid.json?.effectivePlan ?? null,
      textLimit: paid.json?.textLimit ?? null,
      syncFirst: paid.json?.sync?.first?.claim ?? null,
      syncDup: paid.json?.sync?.second?.claim ?? null,
    },
  );
  record(
    "05_quota_after_premium",
    paid.json?.textLimit === EXPECTED_LIMITS.premium,
    { textLimit: paid.json?.textLimit ?? null, expected: EXPECTED_LIMITS.premium },
  );
  record(
    "05_idempotent_duplicate_on_activate",
    paid.json?.sync?.second?.claim === "duplicate",
    { second: paid.json?.sync?.second ?? null },
  );

  // Portal via app API (synced customer) + ops direct
  const portalApp = vercelCurl("/api/billing/portal", { method: "POST", data: {}, jar });
  const portalUrl = typeof portalApp.json?.url === "string" ? portalApp.json.url : null;
  record(
    "06_portal_via_app",
    portalApp.status === 200 && Boolean(portalUrl) && /stripe\.com/i.test(portalUrl),
    {
      status: portalApp.status,
      hasUrl: Boolean(portalUrl),
      host: portalUrl
        ? (() => {
            try {
              return new URL(portalUrl).hostname;
            } catch {
              return null;
            }
          })()
        : null,
      error: portalApp.json?.error ?? null,
      code: portalApp.json?.code ?? null,
    },
  );

  if (customerId) {
    const portalOps = ops("portal_session", { customerId });
    record("06_portal_via_ops", portalOps.status === 200 && portalOps.json?.ok === true, {
      host: portalOps.json?.host ?? null,
      code: portalOps.json?.code ?? null,
    });
  } else {
    record("06_portal_via_ops", false, { error: "no_customer" });
  }

  // Upgrade Pro then Business while subscription is still active
  const toPro = ops("change_plan", { userId, subscriptionId, plan: "pro" });
  record(
    "07_change_to_pro",
    toPro.status === 200 && toPro.json?.ok === true && toPro.json?.effectivePlan === "pro",
    {
      effectivePlan: toPro.json?.effectivePlan ?? null,
      textLimit: toPro.json?.textLimit ?? null,
      sync: toPro.json?.sync?.claim ?? null,
    },
  );
  record("07_quota_after_pro", toPro.json?.textLimit === EXPECTED_LIMITS.pro, {
    textLimit: toPro.json?.textLimit ?? null,
    expected: EXPECTED_LIMITS.pro,
  });

  const toBiz = ops("change_plan", { userId, subscriptionId, plan: "business" });
  record(
    "08_change_to_business",
    toBiz.status === 200 && toBiz.json?.ok === true && toBiz.json?.effectivePlan === "business",
    {
      effectivePlan: toBiz.json?.effectivePlan ?? null,
      textLimit: toBiz.json?.textLimit ?? null,
      sync: toBiz.json?.sync?.claim ?? null,
    },
  );
  record("08_quota_after_business", toBiz.json?.textLimit === EXPECTED_LIMITS.business, {
    textLimit: toBiz.json?.textLimit ?? null,
    expected: EXPECTED_LIMITS.business,
  });

  // Fail payment → past_due + grace, keep Business entitlements
  const fail = ops("fail_payment", { userId, customerId, subscriptionId });
  record(
    "09_payment_failed_grace",
    fail.status === 200 &&
      fail.json?.ok === true &&
      fail.json?.graceSet === true &&
      fail.json?.nativePastDue === true,
    {
      effectivePlan: fail.json?.effectivePlan ?? null,
      stripeStatus: fail.json?.subscription?.stripe_status ?? null,
      graceSet: fail.json?.graceSet ?? null,
      stripeLiveStatus: fail.json?.stripeSubscriptionStatus ?? null,
      nativePastDue: fail.json?.nativePastDue ?? null,
      note: fail.json?.note ?? null,
    },
  );
  record(
    "09_quota_kept_during_grace",
    fail.json?.effectivePlan === "business" &&
      fail.json?.textLimit === EXPECTED_LIMITS.business,
    { textLimit: fail.json?.textLimit ?? null, plan: fail.json?.effectivePlan ?? null },
  );

  // Cancel → free
  const cancel = ops("cancel_subscription", { userId, subscriptionId });
  record(
    "10_cancel_to_free",
    cancel.status === 200 &&
      cancel.json?.effectivePlan === "free" &&
      (cancel.json?.ok === true ||
        cancel.json?.subscription?.stripe_status === "canceled"),
    {
      effectivePlan: cancel.json?.effectivePlan ?? null,
      textLimit: cancel.json?.textLimit ?? null,
      stripeStatus: cancel.json?.subscription?.stripe_status ?? null,
      syncApplied: cancel.json?.syncApplied ?? null,
      okFlag: cancel.json?.ok ?? null,
    },
  );
  record("10_quota_after_cancel", cancel.json?.textLimit === EXPECTED_LIMITS.free, {
    textLimit: cancel.json?.textLimit ?? null,
    expected: EXPECTED_LIMITS.free,
  });

  // Renew Business with new subscription (same customer)
  const renew = ops("create_paid_subscription", {
    userId,
    email,
    plan: "business",
    customerId,
  });
  const renewSubId = renew.json?.subscriptionId || null;
  record(
    "11_renew_business",
    renew.status === 200 && renew.json?.ok === true && renew.json?.effectivePlan === "business",
    {
      effectivePlan: renew.json?.effectivePlan ?? null,
      textLimit: renew.json?.textLimit ?? null,
      livemode: renew.json?.livemode ?? null,
    },
  );

  // Final portal after renew
  const portalRenew = vercelCurl("/api/billing/portal", { method: "POST", data: {}, jar });
  record(
    "11_portal_after_renew",
    portalRenew.status === 200 && typeof portalRenew.json?.url === "string",
    {
      status: portalRenew.status,
      hasUrl: typeof portalRenew.json?.url === "string",
      code: portalRenew.json?.code ?? null,
    },
  );

  // Cleanup renew sub
  if (renewSubId) {
    const cleanup = ops("cancel_subscription", { userId, subscriptionId: renewSubId });
    record("12_cleanup_cancel", cleanup.status === 200 && cleanup.json?.effectivePlan === "free", {
      effectivePlan: cleanup.json?.effectivePlan ?? null,
    });
  } else {
    record("12_cleanup_cancel", false, { error: "no_renew_sub" });
  }

  // Snapshot final
  const snap = ops("snapshot", { userId });
  record("12_final_snapshot_free", snap.json?.effectivePlan === "free", {
    effectivePlan: snap.json?.effectivePlan ?? null,
    subscription: snap.json?.subscription ?? null,
  });

  finish(results.some((r) => !r.ok) ? 2 : 0);
}

function finish(code) {
  const failed = results.filter((r) => !r.ok).map((r) => r.id);
  console.log(
    JSON.stringify(
      {
        deployment: DEPLOYMENT,
        summary: {
          pass: results.filter((r) => r.ok).length,
          fail: failed.length,
          total: results.length,
        },
        failed,
        results,
      },
      null,
      2,
    ),
  );
  process.exit(code);
}

main().catch((err) => {
  console.error(JSON.stringify({ ok: false, error: String(err?.message || err) }));
  process.exit(1);
});
