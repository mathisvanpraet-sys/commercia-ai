-- Preview / manual apply only (commercia-ai-preview). DO NOT run on Production without review.
-- Marketing calendar: calendars, posts, campaigns + RLS.
-- Text quota for generation remains via public.record_generation (tool = calendrier).
-- Safe to re-run (IF NOT EXISTS / CREATE OR REPLACE).

begin;

-- 1) Calendars
create table if not exists public.marketing_calendars (
  id uuid primary key default extensions.gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  creation_id uuid references public.creations (id) on delete set null,
  title text not null check (char_length(btrim(title)) > 0 and char_length(title) <= 400),
  company_name text not null default '' check (char_length(company_name) <= 200),
  sector text not null default '' check (char_length(sector) <= 120),
  audience text not null default '' check (char_length(audience) <= 200),
  networks text[] not null default '{}',
  goals text not null default '' check (char_length(goals) <= 500),
  frequency text not null default '' check (char_length(frequency) <= 80),
  promotions text not null default '' check (char_length(promotions) <= 500),
  events text not null default '' check (char_length(events) <= 500),
  start_date date not null,
  demo boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists marketing_calendars_user_created_idx
  on public.marketing_calendars (user_id, created_at desc);

-- 2) Campaigns
create table if not exists public.marketing_campaigns (
  id uuid primary key default extensions.gen_random_uuid(),
  calendar_id uuid not null references public.marketing_calendars (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) > 0 and char_length(name) <= 200),
  description text not null default '' check (char_length(description) <= 1000),
  start_date date,
  end_date date,
  objective text not null default '' check (char_length(objective) <= 300),
  networks text[] not null default '{}',
  status text not null default 'Idee'
    check (status in ('Idee', 'A preparer', 'Pret', 'Programme', 'Publie', 'Annule')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  check (end_date is null or start_date is null or end_date >= start_date)
);

create index if not exists marketing_campaigns_calendar_idx
  on public.marketing_campaigns (calendar_id, created_at desc);

-- 3) Posts
create table if not exists public.marketing_posts (
  id uuid primary key default extensions.gen_random_uuid(),
  calendar_id uuid not null references public.marketing_calendars (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  campaign_id uuid references public.marketing_campaigns (id) on delete set null,
  day_index integer not null check (day_index >= 1 and day_index <= 31),
  post_date date not null,
  objective text not null default '' check (char_length(objective) <= 300),
  content_type text not null default 'Conseil' check (char_length(content_type) <= 80),
  network text not null default 'Instagram' check (char_length(network) <= 40),
  subject text not null default '' check (char_length(subject) <= 200),
  hook text not null default '' check (char_length(hook) <= 300),
  body text not null default '' check (char_length(body) <= 4000),
  hashtags text not null default '' check (char_length(hashtags) <= 500),
  suggested_time text not null default '10:00' check (char_length(suggested_time) <= 16),
  visual_idea text not null default '' check (char_length(visual_idea) <= 400),
  cta text not null default '' check (char_length(cta) <= 200),
  status text not null default 'Idee'
    check (status in ('Idee', 'A preparer', 'Pret', 'Programme', 'Publie', 'Annule')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (calendar_id, day_index)
);

create index if not exists marketing_posts_calendar_date_idx
  on public.marketing_posts (calendar_id, post_date);
create index if not exists marketing_posts_user_idx
  on public.marketing_posts (user_id, post_date desc);

-- 4) RLS
alter table public.marketing_calendars enable row level security;
alter table public.marketing_campaigns enable row level security;
alter table public.marketing_posts enable row level security;
alter table public.marketing_calendars force row level security;
alter table public.marketing_campaigns force row level security;
alter table public.marketing_posts force row level security;

revoke all on table public.marketing_calendars from public, anon, authenticated;
revoke all on table public.marketing_campaigns from public, anon, authenticated;
revoke all on table public.marketing_posts from public, anon, authenticated;

grant select, insert, update, delete on table public.marketing_calendars to authenticated;
grant select, insert, update, delete on table public.marketing_campaigns to authenticated;
grant select, insert, update, delete on table public.marketing_posts to authenticated;

drop policy if exists marketing_calendars_select_own on public.marketing_calendars;
create policy marketing_calendars_select_own
  on public.marketing_calendars for select to authenticated
  using (user_id = auth.uid());

drop policy if exists marketing_calendars_insert_own on public.marketing_calendars;
create policy marketing_calendars_insert_own
  on public.marketing_calendars for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists marketing_calendars_update_own on public.marketing_calendars;
create policy marketing_calendars_update_own
  on public.marketing_calendars for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists marketing_calendars_delete_own on public.marketing_calendars;
create policy marketing_calendars_delete_own
  on public.marketing_calendars for delete to authenticated
  using (user_id = auth.uid());

drop policy if exists marketing_campaigns_all_own on public.marketing_campaigns;
create policy marketing_campaigns_all_own
  on public.marketing_campaigns for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists marketing_posts_all_own on public.marketing_posts;
create policy marketing_posts_all_own
  on public.marketing_posts for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

commit;

-- Optional check:
-- select to_regclass('public.marketing_calendars') is not null as calendars_ready,
--        to_regclass('public.marketing_posts') is not null as posts_ready,
--        to_regclass('public.marketing_campaigns') is not null as campaigns_ready;
