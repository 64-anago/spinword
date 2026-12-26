create table if not exists public.wordbook_changes (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  word_id uuid not null,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  unique (user_id, id)
);

create index if not exists wordbook_changes_user_word_idx
  on public.wordbook_changes (user_id, word_id);

alter table public.wordbook_changes enable row level security;

drop policy if exists "Users can read their own word changes" on public.wordbook_changes;
create policy "Users can read their own word changes"
  on public.wordbook_changes for select
  using (auth.uid() = user_id);

drop policy if exists "Users can add their own word changes" on public.wordbook_changes;
create policy "Users can add their own word changes"
  on public.wordbook_changes for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own word changes" on public.wordbook_changes;
create policy "Users can update their own word changes"
  on public.wordbook_changes for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
