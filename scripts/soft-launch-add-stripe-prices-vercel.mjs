/**
 * Add known Stripe TEST price IDs to Vercel Production (sensitive).
 * Does not deploy. Does not print raw values in success path beyond confirming Added.
 */
import { spawn } from "node:child_process";
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";

const prices = {
  STRIPE_PRICE_PREMIUM: "price_1UlyGQH5k7aRrxIO9VEp6K4t",
  STRIPE_PRICE_PRO: "price_1UlyGQH5k7aRrxIO6OJ84w4H",
  STRIPE_PRICE_BUSINESS: "price_1UlyGPH5k7aRrxIOCkNH1Yqy",
};

function run(args, stdin) {
  return new Promise((resolve) => {
    const p = spawn("npx", ["--yes", "vercel@latest", ...args], {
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
    } else p.stdin.end();
    p.on("close", (code) => resolve({ code, out, err }));
  });
}

const outDir = join(homedir(), ".commercia-local-backups", "soft-launch-stripe-provision");
mkdirSync(outDir, { recursive: true });
writeFileSync(
  join(outDir, "stripe-test-price-ids.json"),
  JSON.stringify(
    {
      ...prices,
      mode: "test",
      source: "notepad_labels_prenium_pro_business",
      note: "Ignored rk_live / other secrets from local notepad",
    },
    null,
    2,
  ),
);

const results = [];
for (const [name, value] of Object.entries(prices)) {
  await run(["env", "rm", name, "production", "--yes"]);
  const add = await run(["env", "add", name, "production", "--sensitive"], `${value}\n`);
  let safe = `${add.out}${add.err}`;
  for (const v of Object.values(prices)) safe = safe.split(v).join("[REDACTED]");
  results.push({
    name,
    code: add.code,
    ok: /Added/i.test(safe) && add.code === 0,
    snippet: safe.replace(/\s+/g, " ").slice(0, 160),
  });
}

const ls = await run(["env", "ls", "production"]);
const present = {};
for (const name of Object.keys(prices)) {
  present[name] = ls.out.includes(name) || ls.err.includes(name);
}

console.log(JSON.stringify({ results, present }, null, 2));
process.exit(results.every((r) => r.ok) && Object.values(present).every(Boolean) ? 0 : 2);
