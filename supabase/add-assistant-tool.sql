-- Adds the "assistant" marketing tool to an existing Supabase project.
-- Does not delete rows, accounts, plans, or quotas.

alter table public.creations
  drop constraint if exists creations_tool_check;

alter table public.creations
  add constraint creations_tool_check check (
    tool in (
      'instagram',
      'facebook',
      'descriptions',
      'publications',
      'promotions',
      'tiktok',
      'calendrier',
      'assistant'
    )
  );

create or replace function public.tool_min_plan(p_tool text)
returns text
language sql
immutable
as $$
  select case p_tool
    when 'instagram' then 'free'
    when 'facebook' then 'free'
    when 'descriptions' then 'free'
    when 'publications' then 'free'
    when 'promotions' then 'premium'
    when 'tiktok' then 'premium'
    when 'calendrier' then 'pro'
    when 'assistant' then 'pro'
    else null
  end;
$$;
