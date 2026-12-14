/**
 * Fictional local mock: proves x-vercel-set-bypass-cookie => 307,
 * header-only x-vercel-protection-bypass => 200.
 * No real secrets, no Vercel network.
 */
import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";
import { once } from "node:events";

async function withMockServer(handler, fn) {
  const server = http.createServer(handler);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address();
  try {
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    server.close();
  }
}

function mockHandler(req, res) {
  const bypass = req.headers["x-vercel-protection-bypass"];
  const setCookie = req.headers["x-vercel-set-bypass-cookie"];
  if (bypass && setCookie) {
    res.writeHead(307, {
      Location: `http://127.0.0.1${req.url}`,
      "Set-Cookie": "_vercel_bypass_fictional=1; Path=/; HttpOnly",
    });
    res.end();
    return;
  }
  if (bypass) {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        ok: true,
        authProbe: {
          secretConfigured: true,
          secretLengthValid: true,
          bearerProvided: true,
          authorizationFormatValid: true,
        },
      }),
    );
    return;
  }
  res.writeHead(401, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ message: "Protected by Vercel Authentication" }));
}

test("fictional: set-bypass-cookie produces 307 (curl without -L fails)", async () => {
  await withMockServer(mockHandler, async (base) => {
    const res = await fetch(`${base}/api/ops/supabase-env`, {
      method: "GET",
      redirect: "manual",
      headers: {
        Accept: "application/json",
        Authorization: "Bearer fictional-cron-secret-xx",
        "x-vercel-protection-bypass": "fictional-bypass-secret-xx",
        "x-vercel-set-bypass-cookie": "true",
      },
    });
    assert.equal(res.status, 307);
    const loc = res.headers.get("location");
    assert.ok(loc);
    const u = new URL(loc);
    assert.equal(u.pathname, "/api/ops/supabase-env");
    // Never assert on secret-bearing query; Location should be path-only here.
    assert.equal(u.search, "");
  });
});

test("fictional: header-only bypass returns 200 without redirect", async () => {
  await withMockServer(mockHandler, async (base) => {
    const res = await fetch(`${base}/api/ops/supabase-env`, {
      method: "GET",
      redirect: "manual",
      headers: {
        Accept: "application/json",
        Authorization: "Bearer fictional-cron-secret-xx",
        "x-vercel-protection-bypass": "fictional-bypass-secret-xx",
      },
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.authProbe.bearerProvided, true);
  });
});
