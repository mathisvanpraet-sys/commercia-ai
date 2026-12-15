import assert from "node:assert/strict";
import test from "node:test";
import {
  assertVideoJobOwner,
  registerVideoJobOwner,
  resetVideoJobOwners,
  signVideoJobOwner,
} from "./video-job-owners.ts";

test("video job ownership prevents cross-user access", () => {
  resetVideoJobOwners();
  registerVideoJobOwner("job-a", "user-1");
  assert.equal(assertVideoJobOwner("job-a", "user-1"), true);
  assert.equal(assertVideoJobOwner("job-a", "user-2"), false);
  assert.equal(assertVideoJobOwner("missing", "user-1"), false);
  resetVideoJobOwners();
});

test("HMAC owner proof works without in-memory map", () => {
  resetVideoJobOwners();
  const proof = signVideoJobOwner("job-b", "user-9");
  assert.ok(proof.length > 10);
  assert.equal(assertVideoJobOwner("job-b", "user-9", proof), true);
  assert.equal(assertVideoJobOwner("job-b", "user-8", proof), false);
  assert.equal(assertVideoJobOwner("job-b", "user-9", "tampered"), false);
  resetVideoJobOwners();
});
