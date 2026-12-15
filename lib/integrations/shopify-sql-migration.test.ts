import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const connections = readFileSync(join(root, "supabase", "add-shopify-connections-v1.sql"), "utf8");
const changeLog = readFileSync(join(root, "supabase", "add-shopify-change-log-v1.sql"), "utf8");
const videoStorage = readFileSync(join(root, "supabase", "add-video-storage-v1.sql"), "utf8");

test("shopify connections migration is Preview-scoped and RLS forced", () => {
  assert.match(connections, /livffvwtlwlyrfqetbwz/);
  assert.match(connections, /NEVER Production/i);
  assert.match(connections, /create table if not exists public\.shopify_connections/);
  assert.match(connections, /force row level security/);
  assert.match(connections, /grant select, insert, update, delete on table public\.shopify_connections to service_role/);
  assert.match(connections, /revoke all on table public\.shopify_connections from public, anon, authenticated/);
});

test("shopify change log is append-oriented and Preview-scoped", () => {
  assert.match(changeLog, /livffvwtlwlyrfqetbwz/);
  assert.match(changeLog, /create table if not exists public\.shopify_change_log/);
  assert.match(changeLog, /publish_ok/);
  assert.match(changeLog, /force row level security/);
});

test("video storage migration creates private bucket with own-folder RLS", () => {
  assert.match(videoStorage, /livffvwtlwlyrfqetbwz/);
  assert.match(videoStorage, /creation-videos/);
  assert.match(videoStorage, /public = excluded\.public/);
  assert.match(videoStorage, /creation_videos_select_own/);
  assert.match(videoStorage, /auth\.uid\(\)::text/);
  assert.doesNotMatch(videoStorage, /for insert/);
});
