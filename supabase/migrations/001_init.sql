-- NoteLog initial schema migration
-- Run this in Supabase SQL Editor.

-- 1. Extensions
create extension if not exists unaccent;
create extension if not exists pg_trgm;

-- 2. Immutable unaccent wrapper (normalizes Vietnamese diacritics + đ/Đ)
create or replace function public.immutable_unaccent(input text)
returns text
language sql
immutable
parallel safe
strict
set search_path = public, extensions
as $$
  select replace(replace(unaccent('unaccent', input), 'đ', 'd'), 'Đ', 'D');
$$;

-- 3. Tables
create table if not exists public.tabs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  name text not null,
  color text,
  position text not null default 'a0',
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists public.entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  tab_id uuid not null references public.tabs(id) on delete cascade,
  content text not null,
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  edited_at timestamptz,
  deleted_at timestamptz,
  content_tsv tsvector generated always as (
    to_tsvector('simple', public.immutable_unaccent(content))
  ) stored
);

-- 4. Indexes (delta sync, timeline, full-text GIN, trigram GIN)
create index if not exists idx_tabs_user_updated
  on public.tabs (user_id, updated_at);

create index if not exists idx_entries_user_updated
  on public.entries (user_id, updated_at);

create index if not exists idx_entries_tab_created
  on public.entries (tab_id, created_at)
  where deleted_at is null;

create index if not exists idx_entries_content_tsv
  on public.entries using gin (content_tsv);

create index if not exists idx_entries_content_trgm
  on public.entries using gin (lower(public.immutable_unaccent(content)) gin_trgm_ops);

-- 5. Trigger: client-driven updated_at + last-write-wins guard
--    - Only sets updated_at = now() when caller did not change updated_at on a real edit.
--    - Rejects stale updates where incoming updated_at < stored updated_at.
create or replace function public.handle_updated_at_and_lww()
returns trigger
language plpgsql
as $$
begin
  if new.updated_at < old.updated_at then
    return null;
  end if;

  if new.updated_at is not distinct from old.updated_at then
    if new is not distinct from old then
      return null;
    end if;
    new.updated_at := now();
  end if;

  return new;
end;
$$;

drop trigger if exists trg_tabs_updated_at_lww on public.tabs;
create trigger trg_tabs_updated_at_lww
  before update on public.tabs
  for each row
  execute function public.handle_updated_at_and_lww();

drop trigger if exists trg_entries_updated_at_lww on public.entries;
create trigger trg_entries_updated_at_lww
  before update on public.entries
  for each row
  execute function public.handle_updated_at_and_lww();

-- 6. Row Level Security (RLS)
alter table public.tabs enable row level security;
alter table public.entries enable row level security;

drop policy if exists "tabs_select_own" on public.tabs;
create policy "tabs_select_own"
  on public.tabs for select
  using (user_id = auth.uid());

drop policy if exists "tabs_insert_own" on public.tabs;
create policy "tabs_insert_own"
  on public.tabs for insert
  with check (user_id = auth.uid());

drop policy if exists "tabs_update_own" on public.tabs;
create policy "tabs_update_own"
  on public.tabs for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "tabs_delete_own" on public.tabs;
create policy "tabs_delete_own"
  on public.tabs for delete
  using (user_id = auth.uid());

drop policy if exists "entries_select_own" on public.entries;
create policy "entries_select_own"
  on public.entries for select
  using (user_id = auth.uid());

drop policy if exists "entries_insert_own" on public.entries;
create policy "entries_insert_own"
  on public.entries for insert
  with check (user_id = auth.uid());

drop policy if exists "entries_update_own" on public.entries;
create policy "entries_update_own"
  on public.entries for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "entries_delete_own" on public.entries;
create policy "entries_delete_own"
  on public.entries for delete
  using (user_id = auth.uid());

-- 7. Server-side search RPC (unaccent + tsvector + trigram fallback + ts_headline)
create or replace function public.search_entries(
  q text,
  tab uuid default null,
  from_date timestamptz default null,
  to_date timestamptz default null,
  pinned_only bool default false,
  lim int default 50
)
returns table (
  id uuid,
  tab_id uuid,
  tab_name text,
  tab_color text,
  content text,
  pinned boolean,
  created_at timestamptz,
  updated_at timestamptz,
  rank real,
  snippet text
)
language plpgsql
stable
security invoker
set search_path = public, extensions
as $$
declare
  q_clean text := trim(coalesce(q, ''));
  q_norm text := lower(public.immutable_unaccent(q_clean));
  ts_q tsquery;
begin
  if q_norm <> '' then
    ts_q := websearch_to_tsquery('simple', q_norm);
  end if;

  return query
  select
    e.id,
    e.tab_id,
    t.name as tab_name,
    t.color as tab_color,
    e.content,
    e.pinned,
    e.created_at,
    e.updated_at,
    (
      case
        when q_norm = '' then 1.0
        else (
          coalesce(ts_rank(e.content_tsv, ts_q), 0) * 2.0
          + coalesce(word_similarity(q_norm, lower(public.immutable_unaccent(e.content))), 0)
        )
      end
    )::real as rank,
    case
      when q_norm = '' then left(e.content, 180)
      else ts_headline(
        'simple',
        e.content,
        ts_q,
        'StartSel=<mark>, StopSel=</mark>, MaxWords=35, MinWords=12, ShortWord=2'
      )
    end as snippet
  from public.entries e
  join public.tabs t on t.id = e.tab_id
  where e.user_id = auth.uid()
    and e.deleted_at is null
    and t.deleted_at is null
    and (tab is null or e.tab_id = tab)
    and (from_date is null or e.created_at >= from_date)
    and (to_date is null or e.created_at <= to_date)
    and (not pinned_only or e.pinned = true)
    and (
      q_norm = ''
      or (ts_q is not null and e.content_tsv @@ ts_q)
      or lower(public.immutable_unaccent(e.content)) like '%' || q_norm || '%'
      or word_similarity(q_norm, lower(public.immutable_unaccent(e.content))) > 0.3
    )
  order by rank desc, e.created_at desc
  limit greatest(1, least(coalesce(lim, 50), 200));
end;
$$;

-- 9. Grants for authenticated role (required alongside RLS)
grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.tabs to authenticated;
grant select, insert, update, delete on table public.entries to authenticated;
grant execute on function public.immutable_unaccent(text) to authenticated;
grant execute on function public.search_entries(text, uuid, timestamptz, timestamptz, bool, int) to authenticated;

-- 10. Enable Realtime
alter table public.tabs replica identity full;
alter table public.entries replica identity full;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'tabs'
  ) then
    alter publication supabase_realtime add table public.tabs;
  end if;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'entries'
  ) then
    alter publication supabase_realtime add table public.entries;
  end if;
end;
$$;
