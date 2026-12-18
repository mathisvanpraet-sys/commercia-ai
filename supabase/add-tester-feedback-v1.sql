-- =============================================================================
-- TESTER FEEDBACK — Preview ONLY (livffvwtlwlyrfqetbwz)
-- NEVER apply on Production (syptbvgoahwbhxqotmdr).
-- Stores kind + body + optional page path, linked to auth.uid() when logged in.
-- No name / email collected.
-- =============================================================================

create table if not exists public.tester_feedback (
  id uuid primary key default extensions.gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  kind text not null check (kind in ('problem', 'liked', 'improvement')),
  body text not null,
  page_path text,
  created_at timestamptz not null default now(),
  constraint tester_feedback_body_len check (char_length(btrim(body)) between 10 and 1000),
  constraint tester_feedback_path_len check (page_path is null or char_length(page_path) <= 120)
);

create index if not exists tester_feedback_user_created_idx
  on public.tester_feedback (user_id, created_at desc);

alter table public.tester_feedback enable row level security;
alter table public.tester_feedback force row level security;

revoke all on table public.tester_feedback from public, anon, authenticated;

create or replace function public.submit_tester_feedback(
  p_kind text,
  p_body text,
  p_page_path text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  path text := nullif(btrim(coalesce(p_page_path, '')), '');
begin
  if uid is null then
    raise exception 'not authenticated';
  end if;
  if p_kind is null or p_kind not in ('problem', 'liked', 'improvement') then
    raise exception 'invalid kind';
  end if;
  if p_body is null or char_length(btrim(p_body)) < 10 or char_length(btrim(p_body)) > 1000 then
    raise exception 'invalid body';
  end if;
  if path is not null and (path not like '/%' or path like '//%' or char_length(path) > 120) then
    raise exception 'invalid path';
  end if;

  insert into public.tester_feedback (user_id, kind, body, page_path)
  values (uid, p_kind, btrim(p_body), path);
end;
$$;

revoke all on function public.submit_tester_feedback(text, text, text) from public, anon;
grant execute on function public.submit_tester_feedback(text, text, text) to authenticated;

create or replace function public.list_own_tester_feedback()
returns table (
  id uuid,
  kind text,
  body text,
  page_path text,
  created_at timestamptz
)
language sql
security definer
set search_path = public
as $$
  select f.id, f.kind, f.body, f.page_path, f.created_at
  from public.tester_feedback f
  where f.user_id = auth.uid()
  order by f.created_at desc
  limit 20;
$$;

revoke all on function public.list_own_tester_feedback() from public, anon;
grant execute on function public.list_own_tester_feedback() to authenticated;
