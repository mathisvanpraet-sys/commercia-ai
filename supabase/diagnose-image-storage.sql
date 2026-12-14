-- READ-ONLY diagnostics for Preview image Storage / RPC.
-- Run in commercia-ai-preview SQL Editor. Does not modify data.
-- Expected after a healthy setup:
--   record_image_creation_exists = true
--   creation_images_bucket_exists = true

select
  to_regprocedure('public.record_image_creation(text, text, text, boolean)') is not null
    as record_image_creation_exists,
  to_regprocedure('public.record_image_generation(text)') is not null
    as record_image_generation_exists,
  exists (
    select 1 from storage.buckets b where b.id = 'creation-images'
  ) as creation_images_bucket_exists;

select id, name, public, file_size_limit, allowed_mime_types
from storage.buckets
where id = 'creation-images';

select policyname, cmd, roles::text
from pg_policies
where schemaname = 'storage'
  and tablename = 'objects'
  and policyname like 'creation_images%'
order by policyname;
