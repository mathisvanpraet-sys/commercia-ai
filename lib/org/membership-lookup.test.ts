import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  isMissingOrganizationMembersRelation,
  isMissingOrganizationsRelation,
  listMembershipsForUser,
} from "./membership-lookup.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const userId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const orgId = "11111111-1111-4111-8111-111111111111";

type QueryResult = { data: unknown; error: { code?: string; message?: string } | null };

function fakeAdmin(handlers: {
  members: QueryResult;
  organizations?: QueryResult;
}): SupabaseClient {
  return {
    from(table: string) {
      const result =
        table === "organization_members"
          ? handlers.members
          : table === "organizations"
            ? (handlers.organizations ?? { data: [], error: null })
            : { data: null, error: { code: "unexpected_table", message: table } };
      const chain = {
        select() {
          return chain;
        },
        eq() {
          return Promise.resolve(result);
        },
        in() {
          return Promise.resolve(result);
        },
      };
      return chain;
    },
  } as unknown as SupabaseClient;
}

test("missing organization_members codes are treated as a solo account signal", () => {
  assert.equal(
    isMissingOrganizationMembersRelation({
      code: "42P01",
      message: 'relation "public.organization_members" does not exist',
    }),
    true,
  );
  assert.equal(
    isMissingOrganizationMembersRelation({
      code: "PGRST205",
      message: "Could not find the table 'public.organization_members' in the schema cache",
    }),
    true,
  );
  assert.equal(
    isMissingOrganizationMembersRelation({
      message: 'relation "organization_members" does not exist',
    }),
    true,
  );
  assert.equal(
    isMissingOrganizationMembersRelation({
      code: "PGRST205",
      details: "Could not find the table 'public.organization_members' in the schema cache",
    }),
    true,
  );
});

test("42P01 and PGRST205 are ignored unless they name organization_members", () => {
  assert.equal(
    isMissingOrganizationMembersRelation({ code: "42P01", message: "relation does not exist" }),
    false,
  );
  assert.equal(isMissingOrganizationMembersRelation({ code: "PGRST205" }), false);
  assert.equal(
    isMissingOrganizationMembersRelation({
      code: "PGRST205",
      message: "Could not find the table 'public.organizations' in the schema cache",
    }),
    false,
  );
  assert.equal(
    isMissingOrganizationMembersRelation({
      code: "42P01",
      message: 'relation "marketing_calendars" does not exist',
    }),
    false,
  );
  assert.equal(
    isMissingOrganizationsRelation({
      code: "PGRST205",
      message: "Could not find the table 'public.organizations' in the schema cache",
    }),
    true,
  );
  assert.equal(
    isMissingOrganizationsRelation({
      code: "PGRST205",
      message: "Could not find the table 'public.organization_members' in the schema cache",
    }),
    false,
  );
});

test("real membership lookup errors are not classified as a missing table", () => {
  assert.equal(
    isMissingOrganizationMembersRelation({
      code: "42501",
      message: "permission denied for table organization_members",
    }),
    false,
  );
  assert.equal(
    isMissingOrganizationMembersRelation({
      code: "PGRST301",
      message: "JWT expired",
    }),
    false,
  );
  assert.equal(
    isMissingOrganizationMembersRelation({
      message: "fetch failed",
    }),
    false,
  );
  assert.equal(
    isMissingOrganizationMembersRelation({
      code: "42703",
      message: "column organization_members.role does not exist",
    }),
    false,
  );
  assert.equal(
    isMissingOrganizationMembersRelation({
      code: "57014",
      message: "canceling statement due to statement timeout",
    }),
    false,
  );
});

test("listMembershipsForUser treats a missing organization_members table as no membership", async () => {
  const listed = await listMembershipsForUser(
    fakeAdmin({
      members: {
        data: null,
        error: {
          code: "PGRST205",
          message: "Could not find the table 'public.organization_members' in the schema cache",
        },
      },
    }),
    userId,
  );
  assert.equal(listed.ok, true);
  if (listed.ok) assert.deepEqual(listed.memberships, []);
});

test("listMembershipsForUser fails closed when 42P01/PGRST205 do not name organization_members", async () => {
  const bare = await listMembershipsForUser(
    fakeAdmin({
      members: {
        data: null,
        error: { code: "PGRST205", message: "Could not find the table in the schema cache" },
      },
    }),
    userId,
  );
  assert.equal(bare.ok, false);
  if (!bare.ok) assert.equal(bare.code, "organization_membership_unreadable");

  const otherTable = await listMembershipsForUser(
    fakeAdmin({
      members: {
        data: null,
        error: {
          code: "42P01",
          message: 'relation "organizations" does not exist',
        },
      },
    }),
    userId,
  );
  assert.equal(otherTable.ok, false);
  if (!otherTable.ok) assert.equal(otherTable.status, 503);
});

test("listMembershipsForUser still fails closed on permission and network errors", async () => {
  const denied = await listMembershipsForUser(
    fakeAdmin({
      members: {
        data: null,
        error: { code: "42501", message: "permission denied for table organization_members" },
      },
    }),
    userId,
  );
  assert.equal(denied.ok, false);
  if (!denied.ok) {
    assert.equal(denied.status, 503);
    assert.equal(denied.code, "organization_membership_unreadable");
  }

  const network = await listMembershipsForUser(
    fakeAdmin({
      members: {
        data: null,
        error: { message: "fetch failed" },
      },
    }),
    userId,
  );
  assert.equal(network.ok, false);
  if (!network.ok) assert.equal(network.code, "organization_membership_unreadable");
});

test("listMembershipsForUser still fails closed when organizations cannot be read", async () => {
  const listed = await listMembershipsForUser(
    fakeAdmin({
      members: {
        data: [{ organization_id: orgId, role: "owner" }],
        error: null,
      },
      organizations: {
        data: null,
        error: { code: "42501", message: "permission denied for table organizations" },
      },
    }),
    userId,
  );
  assert.equal(listed.ok, false);
  if (!listed.ok) assert.equal(listed.code, "organization_membership_unreadable");
});

test("listMembershipsForUser still returns verified memberships when tables exist", async () => {
  const listed = await listMembershipsForUser(
    fakeAdmin({
      members: {
        data: [{ organization_id: orgId, role: "admin" }],
        error: null,
      },
      organizations: {
        data: [{ id: orgId, name: "Quai", billing_user_id: userId, suspended_at: null }],
        error: null,
      },
    }),
    userId,
  );
  assert.equal(listed.ok, true);
  if (listed.ok) {
    assert.equal(listed.memberships.length, 1);
    assert.equal(listed.memberships[0]?.organizationId, orgId);
    assert.equal(listed.memberships[0]?.role, "admin");
    assert.equal(listed.memberships[0]?.accessible, true);
  }
});

test("account overlay still fail-closes unreadable memberships and treats empty lists as personal", () => {
  const account = readFileSync(join(root, "lib/supabase/account-record.ts"), "utf8");
  const lookup = readFileSync(join(root, "lib/org/membership-lookup.ts"), "utf8");
  assert.match(lookup, /isMissingOrganizationMembersRelation/);
  assert.match(lookup, /organization_membership_unreadable/);
  assert.match(account, /listed.memberships.length === 0/);
  assert.match(account, /kind: "unreadable"/);
});
