import assert from "node:assert/strict";
import test from "node:test";
import {
  assertVideoJobOwner,
  registerVideoJobOwner,
  resetVideoJobOwners,
} from "./video-job-owners.ts";

test("video job ownership prevents cross-user access", () => {
  resetVideoJobOwners();
  registerVideoJobOwner("job-a", "user-1");
  assert.equal(assertVideoJobOwner("job-a", "user-1"), true);
  assert.equal(assertVideoJobOwner("job-a", "user-2"), false);
  assert.equal(assertVideoJobOwner("missing", "user-1"), false);
  resetVideoJobOwners();
});
