/**
 * Force-set Preview STRIPE_PRICE_* to IDs ensured against the live Preview Stripe TEST key
 * (account Qju2nT6BrB via /api/ops/preview-stripe-prices). Preview only.
 */
import { spawn } from "node:child_process";

const prices = {
  STRIPE_PRICE_PREMIUM: "price_1UlxTDQju2nT6BrB9PmYiCeI",
  STRIPE_PRICE_PRO: "price_1Unou9Qju2nT6BrBhUF7VAuy",
  STRIPE_PRICE_BUSINESS: "price_1Unou9Qju2nT6BrBK5afmwuH",
};

function run(args, stdin) {
  return new Promise((resolve) => {
    const p = spawn("npx", ["--yes", "vercel", ...args], {
      cwd: process.cwd(),
      shell: true,
      stdio: ["pipe", "pipe", "pipe"],
    });
    let out = "";
    let err = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (err += d));
    if (stdin != null) {
      p.stdin.write(stdin);
      p.stdin.end();
    } else {
      p.stdin.end();
    }
    p.on("close", (code) => resolve({ code, out, err }));
  });
}

function redact(text) {
  let safe = `${text}`;
  for (const v of Object.values(prices)) safe = safe.split(v).join("[REDACTED]");
  return safe.replace(/\s+/g, " ").slice(0, 280);
}

const setRes = await run([
  "env",
  "set",
  ...Object.entries(prices).map(([k, v]) => `${k}=${v}`),
  "--environment",
  "preview",
  "--force",
  "--type",
  "secret",
  "--json",
]);

const setOk =
  setRes.code === 0 &&
  !/error|action_required/i.test(`${setRes.out}${setRes.err}`);

console.log(
  JSON.stringify(
    {
      setOk,
      setCode: setRes.code,
      setSnippet: redact(`${setRes.out}${setRes.err}`),
      idPrefixes: Object.fromEntries(
        Object.entries(prices).map(([k, v]) => [k, v.slice(0, 12)]),
      ),
      accountHint: "Qju2nT6BrB_ensured",
    },
    null,
    2,
  ),
);

process.exit(setOk ? 0 : 2);
