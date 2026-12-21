import assert from "node:assert/strict";
import test from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { assertAccountDeleteAllowed } from "./account-delete-guard.ts";

const userId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const orgId = "11111111-1111-4111-8111-111111111111";

type QueryError = { code?: string; message?: string };

function fakeAdmin(handlers: {
  organizations?: { data?: unknown; error?: QueryError | null };
  memberCount?: { count?: number | null; error?: QueryError | null };
  memberDelete?: { error?: QueryError | null };
}): SupabaseClient {
  return {
    from(table: string) {
      const chain = {
        select() {
          return chain;
        },
        delete() {
          return chain;
        },
        eq() {
          if (table === "organizations") {
            return Promise.resolve({
              data: handlers.organizations?.data ?? [],
              error: handlers.organizations?.error ?? null,
            });
          }
          if (table === "organization_members") {
            if (handlers.memberDelete) {
              return Promise.resolve({ error: handlers.memberDelete.error ?? null });
            }
            return Promise.resolve({
              count: handlers.memberCount?.count ?? 1,
              error: handlers.memberCount?.error ?? null,
            });
          }
          return Promise.resolve({ data: null, error: { code: "unexpected_table", message: table } });
        },
      };
      return chain;
    },
  } as unknown as SupabaseClient;
}

test("account delete treats missing organizations table as a solo account", async () => {
  const allowed = await assertAccountDeleteAllowed(
    fakeAdmin({
      organizations: {
        error: {
          code: "PGRST205",
          message: "Could not find the table 'public.organizations' in the schema cache",
        },
      },
      memberDelete: {
        error: {
          code: "PGRST205",
          message: "Could not find the table 'public.organization_members' in the schema cache",
        },
      },
    }),
    userId,
  );
  assert.equal(allowed.ok, true);
});

test("account delete never ignores a real organizations read error", async () => {
  const denied = await assertAccountDeleteAllowed(
    fakeAdmin({
      organizations: {
        data: null,
        error: { code: "42501", message: "permission denied for table organizations" },
      },
    }),
    userId,
  );
  assert.equal(denied.ok, false);
  if (!denied.ok) {
    assert.equal(denied.status, 503);
    assert.match(denied.error, /organisation/i);
  }

  const network = await assertAccountDeleteAllowed(
    fakeAdmin({
      organizations: {
        error: { message: "fetch failed" },
      },
    }),
    userId,
  );
  assert.equal(network.ok, false);
  if (!network.ok) assert.equal(network.status, 503);

  const unnamed = await assertAccountDeleteAllowed(
    fakeAdmin({
      organizations: {
        error: { code: "PGRST205", message: "Could not find the table in the schema cache" },
      },
    }),
    userId,
  );
  assert.equal(unnamed.ok, false);
});

test("account delete refuses a billing owner who still has collaborators", async () => {
  const blocked = await assertAccountDeleteAllowed(
    fakeAdmin({
      organizations: { data: [{ id: orgId, name: "Quai" }] },
      memberCount: { count: 2 },
    }),
    userId,
  );
  assert.equal(blocked.ok, false);
  if (!blocked.ok) {
    assert.equal(blocked.status, 409);
    assert.match(blocked.error, /collaborateurs/);
  }
});

test("account delete fails closed when member count cannot be read", async () => {
  const denied = await assertAccountDeleteAllowed(
    fakeAdmin({
      organizations: { data: [{ id: orgId, name: "Quai" }] },
      memberCount: {
        error: { code: "42501", message: "permission denied for table organization_members" },
      },
    }),
    userId,
  );
  assert.equal(denied.ok, false);
  if (!denied.ok) assert.equal(denied.status, 503);
});
