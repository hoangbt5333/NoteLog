-- Grant table and RPC privileges to authenticated role (required alongside RLS)
-- Safe/idempotent: also ensures edited_at exists if 002 wasn't run yet.
alter table public.entries
  add column if not exists edited_at timestamptz;

grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.tabs to authenticated;
grant select, insert, update, delete on table public.entries to authenticated;
grant execute on function public.immutable_unaccent(text) to authenticated;
grant execute on function public.search_entries(text, uuid, timestamptz, timestamptz, bool, int) to authenticated;
