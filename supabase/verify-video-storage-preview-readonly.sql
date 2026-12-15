-- =============================================================================
-- READ-ONLY — verify creation-videos bucket on Preview (livffvwtlwlyrfqetbwz)
-- NEVER run against Production (syptbvgoahwbhxqotmdr). No writes.
-- =============================================================================

select
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
from storage.buckets
where id = 'creation-videos';

select
  pol.polname as policy_name,
  pol.polcmd as command,
  roles.rolname as role_name
from pg_policy pol
join pg_class cls on cls.oid = pol.polrelid
join pg_namespace nsp on nsp.oid = cls.relnamespace
left join lateral unnest(pol.polroles) as r(oid) on true
left join pg_roles roles on roles.oid = r.oid
where nsp.nspname = 'storage'
  and cls.relname = 'objects'
  and pol.polname in ('creation_videos_select_own', 'creation_videos_delete_own')
order by pol.polname;

-- Expect: public = false, one row for bucket; select + delete policies present.
-- Expect: NO insert policy named creation_videos_* for authenticated.
