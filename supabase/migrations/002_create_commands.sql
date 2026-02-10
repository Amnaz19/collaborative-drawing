create table if not exists public.commands (
  id bigint generated always as identity primary key,
  type text not null,
  created_at timestamp with time zone default now()
);

alter table public.commands enable row level security;

drop policy if exists "commands_select_all" on public.commands;
drop policy if exists "commands_insert_all" on public.commands;

create policy "commands_select_all"
  on public.commands for select
  to anon
  using (true);

create policy "commands_insert_all"
  on public.commands for insert
  to anon
  with check (true);
