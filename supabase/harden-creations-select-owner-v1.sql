-- Preview hardening: creations SELECT is owner-only.
-- Do NOT apply to Production (syptbvgoahwbhxqotmdr) without an explicit human order.
-- Wave C add-organizations-v1.sql currently lets org members read colleagues' creations
-- via PostgREST even though the Next.js API already scopes user_id.

drop policy if exists creations_select on public.creations;
create policy creations_select on public.creations
  for select to authenticated
  using (user_id = (select auth.uid()));
