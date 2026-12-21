-- Private App-Daten (Schießbuch, Batterien, Einsatz-Checkliste teilen sich diese Tabelle).
-- REKONSTRUKTION zur Dokumentation – die Tabelle existiert bereits in Supabase. Idempotent.
create table if not exists public.app_data (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  app text not null,                 -- 'schiessbuch' | 'batterien' | 'checkliste'
  data jsonb not null default '{}',
  updated_at timestamptz not null default now(),
  primary key (user_id, app)
);
alter table public.app_data enable row level security;
grant select, insert, update, delete on public.app_data to authenticated;
drop policy if exists "own_select" on public.app_data;
drop policy if exists "own_insert" on public.app_data;
drop policy if exists "own_update" on public.app_data;
drop policy if exists "own_delete" on public.app_data;
create policy "own_select" on public.app_data for select to authenticated using (user_id = auth.uid());
create policy "own_insert" on public.app_data for insert to authenticated with check (user_id = auth.uid());
create policy "own_update" on public.app_data for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own_delete" on public.app_data for delete to authenticated using (user_id = auth.uid());
