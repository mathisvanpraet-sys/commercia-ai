import assert from "node:assert/strict";
import test from "node:test";
import { isMissingNamedRelation } from "./missing-relation.ts";

test("missing relation requires the table name", () => {
  assert.equal(
    isMissingNamedRelation(
      { code: "42P01", message: 'relation "usage_media_months" does not exist' },
      "usage_media_months",
    ),
    true,
  );
  assert.equal(
    isMissingNamedRelation({ code: "42P01", message: "undefined_table" }, "usage_media_months"),
    false,
  );
  assert.equal(
    isMissingNamedRelation(
      { code: "PGRST205", message: "Could not find the table public.organization_members" },
      "usage_media_months",
    ),
    false,
  );
  assert.equal(
    isMissingNamedRelation(
      { code: "42501", message: "permission denied for table usage_media_months" },
      "usage_media_months",
    ),
    false,
  );
});
