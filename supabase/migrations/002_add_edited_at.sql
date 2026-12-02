-- Add edited_at to distinguish content edits from pin/unpin updates
alter table public.entries
  add column if not exists edited_at timestamptz;
