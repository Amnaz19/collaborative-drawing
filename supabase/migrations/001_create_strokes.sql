create table if not exists public.strokes (
  stroke_id text primary key,
  user_id text not null,
  brush_type text not null,
  color text not null,
  positions jsonb not null,
  brush_params jsonb not null,
  created_at timestamp with time zone default now()
);

alter table public.strokes enable row level security;

drop policy if exists "strokes_select_all" on public.strokes;
drop policy if exists "strokes_insert_all" on public.strokes;
drop policy if exists "strokes_delete_all" on public.strokes;

create policy "strokes_select_all"
  on public.strokes for select
  to anon
  using (true);

create policy "strokes_insert_all"
  on public.strokes for insert
  to anon
  with check (true);

create policy "strokes_delete_all"
  on public.strokes for delete
  to anon
  using (true);
