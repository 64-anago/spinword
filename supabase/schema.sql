create table if not exists public.wordbook_words (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  payload jsonb not null,
  updated_at timestamptz not null default now(),
  unique (user_id, id)
);

alter table public.wordbook_words enable row level security;

create policy "Users can read their own words"
  on public.wordbook_words for select
  using (auth.uid() = user_id);

create policy "Users can add their own words"
  on public.wordbook_words for insert
  with check (auth.uid() = user_id);

create policy "Users can update their own words"
  on public.wordbook_words for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete their own words"
  on public.wordbook_words for delete
  using (auth.uid() = user_id);

create table if not exists public.wordbook_changes (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  word_id uuid not null,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  unique (user_id, id)
);

alter table public.wordbook_changes enable row level security;

create policy "Users can read their own word changes"
  on public.wordbook_changes for select
  using (auth.uid() = user_id);

create policy "Users can add their own word changes"
  on public.wordbook_changes for insert
  with check (auth.uid() = user_id);

create policy "Users can update their own word changes"
  on public.wordbook_changes for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
create table if not exists public.wordbook_test_list_changes (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  payload jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists wordbook_test_list_changes_user_idx
  on public.wordbook_test_list_changes (user_id, id);

alter table public.wordbook_test_list_changes enable row level security;

drop policy if exists "Users can read their test list changes" on public.wordbook_test_list_changes;
create policy "Users can read their test list changes"
  on public.wordbook_test_list_changes for select using (auth.uid() = user_id);

drop policy if exists "Users can add their test list changes" on public.wordbook_test_list_changes;
create policy "Users can add their test list changes"
  on public.wordbook_test_list_changes for insert with check (auth.uid() = user_id);

drop policy if exists "Users can update their test list changes" on public.wordbook_test_list_changes;
create policy "Users can update their test list changes"
  on public.wordbook_test_list_changes for update
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
