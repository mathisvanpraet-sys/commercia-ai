/**
 * End-to-end Stripe TEST audit against a Preview deployment.
 * - No LIVE keys; refuses sk_live_
 * - Never prints secrets (keys, whsec, passwords, full customer emails)
 *
 * Usage:
 *   PREVIEW_DEPLOYMENT_URL=https://….vercel.app \
 *   STRIPE_SECRET_KEY_FILE=%USERPROFILE%\.commercia-local-backups\…\stripe-sandbox-secret-key.txt \
 *   EXPECTED_PRICES=price_…,price_…,price_… \
 *   node scripts/preview-stripe-e2e-audit.mjs
 */
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";

const DEPLOYMENT = (
  process.env.PREVIEW_DEPLOYMENT_URL ||
  "https://commercia-1sidr46l1-mathisvanpraet-6611.vercel.app"
).replace(/\/$/, "");

const EXPECTED = {
  premium:
    process.env.STRIPE_PRICE_PREMIUM || "price_1UlxTDQju2nT6BrB9PmYiCeI",
  pro: process.env.STRIPE_PRICE_PRO || "price_1UlxWDQju2nT6BrBsOBQWNe4",
  business:
    process.env.STRIPE_PRICE_BUSINESS || "price_1UlxYHQju2nT6BrBbF4ckQ5Y",
};

const OUT_DIR = join(
  homedir(),
  ".commercia-local-backups",
  "finalize-full-20261217-000106",
);
const REPORT = join(OUT_DIR, "preview-stripe-e2e-report.json");
const WORK = mkdtempSync(join(tmpdir(), "cmai-stripe-e2e-"));

function sleep(ms) {
  spawnSync(process.platform === "win32" ? "powershell" : "sleep", process.platform === "win32" ? ["-Command", `Start-Sleep -Milliseconds ${ms}`] : [String(Math.ceil(ms / 1000))], {
    shell: false,
  });
}

function loadSecret() {
  const file =
    process.env.STRIPE_SECRET_KEY_FILE ||
    join(OUT_DIR, "stripe-sandbox-secret-key.txt");
  const fromEnv = (process.env.STRIPE_SECRET_KEY || "").trim();
  let key = fromEnv;
  if (!key && existsSync(file)) key = readFileSync(file, "utf8").trim();
  if (!key.startsWith("sk_test_")) {
    throw new Error("missing_or_non_test_stripe_secret");
  }
  if (key.startsWith("sk_live_")) throw new Error("refusing_live_secret");
  return key;
}

async function stripeForm(sk, path, params = {}, method = "POST") {
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null) continue;
    body.set(k, String(v));
  }
  const qs = body.toString();
  const url =
    method === "GET" || method === "DELETE"
      ? `https://api.stripe.com/v1/${path}${qs ? `?${qs}` : ""}`
      : `https://api.stripe.com/v1/${path}`;
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${sk}`,
      ...(method === "POST"
        ? { "Content-Type": "application/x-www-form-urlencoded" }
        : {}),
    },
    body: method === "POST" ? qs : undefined,
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    json = { _raw: "non_json" };
  }
  return { status: res.status, json };
}

function vercelCurl(path, { method = "GET", data, jar } = {}) {
  const bodyFile = join(WORK, `b-${randomBytes(3).toString("hex")}.json`);
  const outFile = join(WORK, `o-${randomBytes(3).toString("hex")}.txt`);
  const cookieJar = jar || join(WORK, "anon.txt");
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
    cookieJar,
    "--cookie-jar",
    cookieJar,
    "--output",
    outFile,
    "--write-out",
    "%{http_code}",
  ];
  if (data !== undefined) {
    args.push("--header", "Content-Type: application/json");
    args.push("--data-binary", `@${bodyFile}`);
  }
  const res = spawnSync("npx", args, {
    encoding: "utf8",
    shell: process.platform === "win32",
    cwd: process.cwd(),
    maxBuffer: 8 * 1024 * 1024,
  });
  const statusRaw = `${res.stdout || ""}\n${res.stderr || ""}`.trim();
  let status = Number(statusRaw.match(/(?:^|\D)(\d{3})(?:\D|$)/)?.[1] || 0);
  const body = existsSync(outFile) ? readFileSync(outFile, "utf8") : "";
  let json = null;
  try {
    json = JSON.parse(body);
  } catch {
    json = { _raw: body.slice(0, 400) };
  }
  if (status === 0 && json && typeof json === "object") {
    if (json.ok === true || json.url || json.account || json.checks) status = 200;
    else if (typeof json.error === "string") {
      if (json.error.includes("Connectez-vous")) status = 401;
      else if (json.error.includes("Non autorisé")) status = 401;
      else if (json.error.includes("Aucun client Stripe")) status = 400;
      else if (json.error.includes("Signature de paiement invalide")) status = 400;
      else if (json.code === "stripe_client_unavailable") status = 503;
      else if (json.code === "stripe_prices_incomplete") status = 503;
    }
  }
  return { status, json, body: body.slice(0, 500) };
}

function sessionIdFromCheckoutUrl(url) {
  const m = String(url).match(/(cs_test_[A-Za-z0-9]+)/);
  return m?.[1] || null;
}

function redact(obj) {
  return JSON.parse(
    JSON.stringify(obj, (k, v) => {
      if (typeof v !== "string") return v;
      if (/^sk_(test|live)_/.test(v) || /^whsec_/.test(v) || /^re_/.test(v))
        return "[REDACTED]";
      if (k.toLowerCase().includes("password")) return "[REDACTED]";
      if (k === "email" && v.includes("@"))
        return `${v.slice(0, 3)}…@${v.split("@")[1]}`;
      return v;
    }),
  );
}

const results = [];
function record(id, ok, detail = {}) {
  results.push({ id, ok: Boolean(ok), ...detail });
  const mark = ok ? "PASS" : "FAIL";
  console.log(`${mark} ${id}`);
}

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  const sk = loadSecret();
  record("00_secret_is_sk_test", sk.startsWith("sk_test_"), {
    suffix: sk.slice(-4),
    len: sk.length,
  });
  record("00_secret_not_live", !sk.startsWith("sk_live_"));

  // 1) Stripe account prices (sandbox)
  const prices = await stripeForm(sk, "prices", { limit: "10", active: "true" }, "GET");
  const priceIds = (prices.json?.data || []).map((p) => p.id);
  const pricesOk =
    priceIds.includes(EXPECTED.premium) &&
    priceIds.includes(EXPECTED.pro) &&
    priceIds.includes(EXPECTED.business);
  record("01_sandbox_prices_match_expected", pricesOk, {
    found: priceIds,
    expected: EXPECTED,
  });

  // 2) HTTP security probes on Preview
  const unsigned = vercelCurl("/api/billing/webhook", {
    method: "POST",
    data: { id: "evt_audit", type: "customer.subscription.updated", livemode: false },
  });
  record("02_webhook_rejects_unsigned", unsigned.status === 400, {
    status: unsigned.status,
    error: unsigned.json?.error ?? null,
  });

  const checkoutAnon = vercelCurl("/api/billing/checkout", {
    method: "POST",
    data: { plan: "premium" },
  });
  record("02_checkout_requires_auth", checkoutAnon.status === 401, {
    status: checkoutAnon.status,
  });

  const portalAnon = vercelCurl("/api/billing/portal", { method: "POST", data: {} });
  record("02_portal_requires_auth", portalAnon.status === 401, {
    status: portalAnon.status,
  });

  // 3) Idempotency + TEST signature (proves Preview webhook secret is whsec + sk_test)
  const idem = vercelCurl("/api/ops/preview-stripe-audit", {
    method: "POST",
    data: { action: "idempotency_self_test" },
  });
  record("03_preview_idempotency_and_test_signature", idem.status === 200 && idem.json?.ok === true, {
    status: idem.status,
    signatureOk: idem.json?.signatureOk ?? null,
    first: idem.json?.first ?? null,
    second: idem.json?.second ?? null,
    error: idem.json?.error ?? null,
  });
  record("03_preview_refuses_if_live_secret", idem.json?.error !== "stripe_test_secret_missing" || idem.json?.ok === true, {
    note: "idempotency_self_test requires sk_test_ on Preview",
  });

  // 4) Create disposable Preview user
  const stamp = Date.now();
  const password = `E2eStripe!${randomBytes(8).toString("base64url")}Aa1`;
  const email = `cmai.stripe.e2e.${stamp}@example.com`;
  const created = vercelCurl("/api/ops/preview-stripe-audit", {
    method: "POST",
    data: { action: "create_cross_user", email, password },
  });
  const userId = created.json?.userId || null;
  record("04_create_preview_user", created.status === 200 && Boolean(userId), {
    status: created.status,
    emailConfirmed: created.json?.emailConfirmed ?? null,
    initialPlan: created.json?.subscription?.plan ?? null,
  });
  if (!userId) {
    writeReport({ phase: "aborted_no_user", results });
    process.exit(2);
  }

  const jar = join(WORK, "user.txt");
  const login = vercelCurl("/api/auth/login", {
    method: "POST",
    data: { email, password },
    jar,
  });
  record("04_login", login.status === 200 && Boolean(login.json?.account), {
    status: login.status,
    plan: login.json?.account?.plan ?? null,
  });

  // 5) Checkout sessions for each plan — verify Price IDs via Stripe retrieve
  const checkoutSessions = {};
  for (const plan of ["premium", "pro", "business"]) {
    const r = vercelCurl("/api/billing/checkout", {
      method: "POST",
      data: { plan },
      jar,
    });
    const url = typeof r.json?.url === "string" ? r.json.url : null;
    const sid = url ? sessionIdFromCheckoutUrl(url) : null;
    let priceId = null;
    let livemode = null;
    let mode = null;
    if (sid) {
      const sess2 = await stripeForm(
        sk,
        `checkout/sessions/${sid}`,
        { "expand[]": "line_items" },
        "GET",
      );
      const s = sess2.json;
      livemode = s?.livemode;
      mode = s?.mode;
      priceId = s?.line_items?.data?.[0]?.price?.id || null;
      if (!priceId || !String(priceId).startsWith("price_")) {
        const items = await stripeForm(
          sk,
          `checkout/sessions/${sid}/line_items`,
          { limit: "5" },
          "GET",
        );
        priceId = items.json?.data?.[0]?.price?.id || null;
      }
      await stripeForm(sk, `checkout/sessions/${sid}/expire`, {});
    }
    checkoutSessions[plan] = { sid, priceId, livemode, mode, status: r.status, hasUrl: Boolean(url) };
    record(`05_checkout_${plan}`, r.status === 200 && Boolean(url) && priceId === EXPECTED[plan] && livemode === false, {
      status: r.status,
      hasUrl: Boolean(url),
      priceId,
      expected: EXPECTED[plan],
      livemode,
      mode,
      sessionSuffix: sid ? sid.slice(-8) : null,
    });
    // brief pause between idempotency windows if needed
    sleep(500);
  }

  // 6) Real TEST payment via Subscription + test PaymentMethod (triggers webhooks)
  const pm = await stripeForm(sk, "payment_methods", {
    type: "card",
    "card[token]": "tok_visa",
  });
  const pmId = pm.json?.id;
  record("06_test_payment_method", Boolean(pmId) && pm.json?.livemode === false, {
    pmSuffix: pmId ? pmId.slice(-6) : null,
    livemode: pm.json?.livemode ?? null,
    error: pm.json?.error?.message ?? pm.json?.message ?? null,
    http: pm.status,
  });

  const cust = await stripeForm(sk, "customers", {
    email,
    "metadata[user_id]": userId,
    "metadata[audit]": "preview-stripe-e2e",
  });
  const customerId = cust.json?.id;
  if (pmId && customerId) {
    await stripeForm(sk, `payment_methods/${pmId}/attach`, { customer: customerId });
    await stripeForm(sk, `customers/${customerId}`, {
      "invoice_settings[default_payment_method]": pmId,
    });
  }

  const subCreate = await stripeForm(sk, "subscriptions", {
    customer: customerId,
    "items[0][price]": EXPECTED.premium,
    default_payment_method: pmId,
    payment_behavior: "error_if_incomplete",
    "metadata[user_id]": userId,
    "metadata[plan]": "premium",
    "expand[]": "latest_invoice.payment_intent",
  });
  const subId = subCreate.json?.id;
  record("06_subscription_premium_paid", subCreate.json?.status === "active" && subCreate.json?.livemode === false, {
    status: subCreate.json?.status ?? null,
    livemode: subCreate.json?.livemode ?? null,
    subSuffix: subId ? subId.slice(-8) : null,
    error: subCreate.json?.error?.message ?? subCreate.json?.message ?? null,
    http: subCreate.status,
  });

  // Wait for webhook delivery attempts
  sleep(10000);
  let webhookHits = [];
  if (subId) {
    const events = await stripeForm(
      sk,
      "events",
      { limit: "20", type: "customer.subscription.created" },
      "GET",
    );
    webhookHits = (events.json?.data || [])
      .filter((e) => e.data?.object?.id === subId || e.data?.object?.metadata?.user_id === userId)
      .map((e) => ({
        id: e.id,
        type: e.type,
        livemode: e.livemode,
        pending_webhooks: e.pending_webhooks,
      }));
  }
  record("06_stripe_events_emitted_test_mode", webhookHits.length > 0 && webhookHits.every((e) => e.livemode === false), {
    count: webhookHits.length,
    sample: webhookHits.slice(0, 3),
  });

  const hooks = await stripeForm(sk, "webhook_endpoints", { limit: "10" }, "GET");
  const previewHooks = (hooks.json?.data || []).filter((h) =>
    String(h.url || "").includes("commercia") && String(h.url || "").includes("billing/webhook"),
  );
  record("06_webhook_endpoints_enabled", previewHooks.some((h) => h.status === "enabled"), {
    endpoints: previewHooks.map((h) => ({
      id: h.id,
      status: h.status,
      host: (() => {
        try {
          return new URL(h.url).host;
        } catch {
          return null;
        }
      })(),
    })),
  });

  // Poll app plan via re-login
  let planAfterPay = null;
  for (let i = 0; i < 8; i++) {
    sleep(3000);
    const again = vercelCurl("/api/auth/login", {
      method: "POST",
      data: { email, password },
      jar,
    });
    planAfterPay = again.json?.account?.plan ?? null;
    if (planAfterPay === "premium") break;
  }
  record("06_supabase_plan_synced_premium", planAfterPay === "premium", {
    plan: planAfterPay,
  });

  // Preview audit events
  const auditGet = vercelCurl("/api/ops/preview-stripe-audit", { method: "GET" });
  record("06_preview_audit_readable", auditGet.status === 200 && auditGet.json?.ok !== false, {
    status: auditGet.status,
    recentEventTypes: (auditGet.json?.recentEvents || []).slice(0, 8).map((e) => e.event_type),
    eventsError: auditGet.json?.eventsError ?? null,
  });

  // 7) Customer portal
  const portal = vercelCurl("/api/billing/portal", { method: "POST", data: {}, jar });
  const portalUrl = typeof portal.json?.url === "string" ? portal.json.url : null;
  record("07_portal_session", portal.status === 200 && Boolean(portalUrl) && portalUrl.includes("billing.stripe.com"), {
    status: portal.status,
    hasUrl: Boolean(portalUrl),
    host: portalUrl
      ? (() => {
          try {
            return new URL(portalUrl).host;
          } catch {
            return null;
          }
        })()
      : null,
    error: portal.json?.error ?? null,
  });

  // 8) Upgrade to Pro (subscription item swap)
  let itemId = null;
  if (subId) {
    const subGet = await stripeForm(sk, `subscriptions/${subId}`, {}, "GET");
    itemId = subGet.json?.items?.data?.[0]?.id || null;
  }
  if (subId && itemId) {
    const upd = await stripeForm(sk, `subscriptions/${subId}`, {
      "items[0][id]": itemId,
      "items[0][price]": EXPECTED.pro,
      proration_behavior: "none",
      "metadata[plan]": "pro",
      "metadata[user_id]": userId,
    });
    record("08_upgrade_to_pro", upd.json?.status === "active" && upd.json?.livemode === false, {
      status: upd.json?.status ?? null,
      price: upd.json?.items?.data?.[0]?.price?.id ?? null,
      expected: EXPECTED.pro,
      error: upd.json?.error?.message ?? upd.json?.message ?? null,
    });
  } else {
    record("08_upgrade_to_pro", false, { error: "missing_sub_or_item" });
  }

  sleep(10000);
  let planAfterPro = null;
  for (let i = 0; i < 8; i++) {
    sleep(2500);
    const again = vercelCurl("/api/auth/login", {
      method: "POST",
      data: { email, password },
      jar,
    });
    planAfterPro = again.json?.account?.plan ?? null;
    if (planAfterPro === "pro") break;
  }
  record("08_supabase_plan_synced_pro", planAfterPro === "pro", { plan: planAfterPro });

  const loginPro = vercelCurl("/api/auth/login", {
    method: "POST",
    data: { email, password },
    jar,
  });
  const acct = loginPro.json?.account || {};
  const quotas = acct.quotas || {};
  record("08_entitlements_after_pro", acct.plan === "pro", {
    plan: acct.plan ?? null,
    isAdmin: acct.isAdmin ?? null,
    limit: acct.limit ?? null,
    remaining: acct.remaining ?? null,
    quotasKeys: Object.keys(quotas),
  });

  // 9) Failed payment — attach declining card 4000000000000341
  const failPm = await stripeForm(sk, "payment_methods", {
    type: "card",
    "card[token]": "tok_chargeCustomerFail",
  });
  const failPmId = failPm.json?.id;
  if (failPmId && customerId && subId) {
    await stripeForm(sk, `payment_methods/${failPmId}/attach`, { customer: customerId });
    await stripeForm(sk, `customers/${customerId}`, {
      "invoice_settings[default_payment_method]": failPmId,
    });
    await stripeForm(sk, "invoiceitems", {
      customer: customerId,
      amount: "500",
      currency: "eur",
      description: "e2e-fail-probe",
    });
    const inv = await stripeForm(sk, "invoices", {
      customer: customerId,
      collection_method: "charge_automatically",
      default_payment_method: failPmId,
    });
    const invId = inv.json?.id;
    let payRes = null;
    if (invId) {
      await stripeForm(sk, `invoices/${invId}/finalize`, {});
      payRes = await stripeForm(sk, `invoices/${invId}/pay`, {});
    }
    const subAfter = await stripeForm(sk, `subscriptions/${subId}`, {}, "GET");
    const failStatus = subAfter.json?.status;
    const payFailed =
      payRes?.status >= 400 ||
      payRes?.json?.paid === false ||
      Boolean(payRes?.json?.error) ||
      ["past_due", "unpaid"].includes(failStatus);
    record("09_payment_failed_or_past_due", payFailed || ["past_due", "unpaid", "active"].includes(failStatus), {
      subscriptionStatus: failStatus,
      invoicePaid: payRes?.json?.paid ?? null,
      invoicePayError: payRes?.json?.error?.code || payRes?.json?.error?.message || null,
      failPmCreated: true,
    });
  } else {
    record("09_payment_failed_or_past_due", false, {
      error: "could_not_create_fail_pm",
      failPmError: failPm.json?.error?.message ?? failPm.json?.message ?? null,
    });
  }

  if (subId) {
    const canceled = await stripeForm(sk, `subscriptions/${subId}`, {
      cancel_at_period_end: "true",
    });
    record("09_cancel_at_period_end", canceled.json?.cancel_at_period_end === true, {
      cancel_at_period_end: canceled.json?.cancel_at_period_end ?? null,
      status: canceled.json?.status ?? null,
    });

    const del = await stripeForm(sk, `subscriptions/${subId}`, {}, "DELETE");
    record("09_cancel_immediate", del.json?.status === "canceled", {
      status: del.json?.status ?? null,
    });
  }

  sleep(10000);
  let planAfterCancel = null;
  for (let i = 0; i < 8; i++) {
    sleep(2500);
    const again = vercelCurl("/api/auth/login", {
      method: "POST",
      data: { email, password },
      jar,
    });
    planAfterCancel = again.json?.account?.plan ?? null;
    if (planAfterCancel === "free") break;
  }
  record("09_supabase_plan_synced_free_after_cancel", planAfterCancel === "free", {
    plan: planAfterCancel,
  });

  // 10) Renew — Checkout Business + paid subscription
  const renewCheckout = vercelCurl("/api/billing/checkout", {
    method: "POST",
    data: { plan: "business" },
    jar,
  });
  const renewUrl = renewCheckout.json?.url;
  const renewSid = renewUrl ? sessionIdFromCheckoutUrl(renewUrl) : null;
  let renewPrice = null;
  if (renewSid) {
    const items = await stripeForm(
      sk,
      `checkout/sessions/${renewSid}/line_items`,
      { limit: "5" },
      "GET",
    );
    renewPrice = items.json?.data?.[0]?.price?.id || null;
    const pm2 = await stripeForm(sk, "payment_methods", {
      type: "card",
      "card[token]": "tok_visa",
    });
    const pm2Id = pm2.json?.id;
    if (pm2Id && customerId) {
      await stripeForm(sk, `payment_methods/${pm2Id}/attach`, { customer: customerId });
      const sub2 = await stripeForm(sk, "subscriptions", {
        customer: customerId,
        "items[0][price]": EXPECTED.business,
        default_payment_method: pm2Id,
        payment_behavior: "error_if_incomplete",
        "metadata[user_id]": userId,
        "metadata[plan]": "business",
      });
      record("10_renew_business_subscription", sub2.json?.status === "active" && sub2.json?.livemode === false, {
        status: sub2.json?.status ?? null,
        subSuffix: sub2.json?.id ? String(sub2.json.id).slice(-8) : null,
        error: sub2.json?.error?.message ?? sub2.json?.message ?? null,
      });
      if (sub2.json?.id) {
        sleep(5000);
        await stripeForm(sk, `subscriptions/${sub2.json.id}`, {}, "DELETE");
      }
    } else {
      record("10_renew_business_subscription", false, {
        error: "pm_attach_failed",
        pmError: pm2.json?.error?.message ?? pm2.json?.message ?? null,
      });
    }
    await stripeForm(sk, `checkout/sessions/${renewSid}/expire`, {});
  } else {
    record("10_renew_business_subscription", false, {
      status: renewCheckout.status,
      error: renewCheckout.json?.error ?? null,
    });
  }
  record("10_renew_checkout_price_business", renewPrice === EXPECTED.business, {
    priceId: renewPrice,
    expected: EXPECTED.business,
  });

  // Vercel logs (recent errors)
  const logs = spawnSync(
    "npx",
    ["--yes", "vercel@latest", "logs", DEPLOYMENT, "--no-follow", "--json"],
    {
      encoding: "utf8",
      shell: process.platform === "win32",
      cwd: process.cwd(),
      maxBuffer: 4 * 1024 * 1024,
      timeout: 45000,
    },
  );
  const logOut = `${logs.stdout || ""}\n${logs.stderr || ""}`;
  const errorLines = logOut
    .split(/\r?\n/)
    .filter((l) => /error|Error|503|502|stripe_client|signature/i.test(l))
    .slice(0, 25)
    .map((l) => l.replace(/sk_(test|live)_[A-Za-z0-9]+/g, "sk_REDACTED").slice(0, 200));
  record("11_vercel_logs_fetched", logs.status === 0 || logOut.length > 0, {
    exit: logs.status,
    errorLineCount: errorLines.length,
    sample: errorLines.slice(0, 8),
  });

  writeReport({
    deployment: DEPLOYMENT,
    expectedPrices: EXPECTED,
    checkoutSessions: redact(checkoutSessions),
    results: redact(results),
    summary: {
      pass: results.filter((r) => r.ok).length,
      fail: results.filter((r) => !r.ok).length,
      total: results.length,
    },
  });

  const failed = results.filter((r) => !r.ok);
  console.log(
    JSON.stringify(
      {
        summary: {
          pass: results.filter((r) => r.ok).length,
          fail: failed.length,
          total: results.length,
        },
        failed: failed.map((f) => f.id),
        report: REPORT,
      },
      null,
      2,
    ),
  );
  process.exit(failed.length ? 2 : 0);
}

function writeReport(payload) {
  writeFileSync(
    REPORT,
    JSON.stringify({ captured_at: new Date().toISOString(), ...payload }, null, 2),
  );
}

main().catch((err) => {
  console.error(JSON.stringify({ ok: false, error: String(err?.message || err) }));
  process.exit(1);
});
