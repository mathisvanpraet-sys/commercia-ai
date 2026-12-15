-- =============================================================================
-- VIDEO STORAGE — OPTIONAL Preview migration (non-destructive)
-- =============================================================================
-- Preview ONLY: livffvwtlwlyrfqetbwz — NEVER Production (syptbvgoahwbhxqotmdr).
-- Creates private Storage bucket for completed AI videos + RLS select/delete own.
-- Uploads remain service_role-only (Next.js API) — no authenticated INSERT.
-- Does NOT enable VIDEO_LIVE_ENABLED or spend. Does NOT delete existing data.
-- Apply: Dashboard SQL Editor on Preview, or PREVIEW_* + scripts/apply-preview-sql.mjs
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'creation-videos',
  'creation-videos',
  false,
  104857600,
  array['video/mp4', 'video/webm']::text[]
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists creation_videos_select_own on storage.objects;
create policy creation_videos_select_own
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'creation-videos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists creation_videos_delete_own on storage.objects;
create policy creation_videos_delete_own
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'creation-videos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Rollback Preview (manual):
-- drop policy if exists creation_videos_delete_own on storage.objects;
-- drop policy if exists creation_videos_select_own on storage.objects;
-- delete from storage.buckets where id = 'creation-videos';
