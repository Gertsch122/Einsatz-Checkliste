-- Urlaubs-Checkliste: Urlaube mit eingeladenen Personen teilen.
-- Einmalig im Supabase SQL Editor ausführen (New query → alles einfügen → Run). Idempotent, darf mehrfach laufen.
-- Getrennt von der Einsatz-Checkliste (shared_missions / team_*): Kollegen sehen keine Urlaube.
--   urlaub_shared  = geteilter Urlaub (Daten wie shared_missions, mit Versionierung)
--   urlaub_members = wer mitarbeiten darf (Beitritt per 6-stelligem Code über join_urlaub)
--   urlaub_files   = Dokumente (PDF/Fotos) geteilter Urlaube als Base64-Teilstücke

create table if not exists public.urlaub_shared (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
  data jsonb not null default '{}',
  version int not null default 1,
  updated_at timestamptz not null default now()
);
create table if not exists public.urlaub_members (
  urlaub_id uuid not null references public.urlaub_shared(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null default '',
  joined_at timestamptz not null default now(),
  primary key (urlaub_id, user_id)
);
create table if not exists public.urlaub_files (
  urlaub_id uuid not null references public.urlaub_shared(id) on delete cascade,
  doc_id text not null,
  part int not null,
  n int not null default 1,
  type text not null default '',
  b text not null,
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (urlaub_id, doc_id, part)
);
alter table public.urlaub_shared enable row level security;
alter table public.urlaub_members enable row level security;
alter table public.urlaub_files enable row level security;
grant select, insert, delete on public.urlaub_shared to authenticated;
-- Ändern nur Inhalt/Version, nie Ersteller oder Code
revoke update on public.urlaub_shared from authenticated;
grant update (data, version, updated_at) on public.urlaub_shared to authenticated;
grant select, insert, update, delete on public.urlaub_members to authenticated;
grant select, insert, update, delete on public.urlaub_files to authenticated;

-- Darf der angemeldete Benutzer diesen Urlaub sehen/bearbeiten? (Ersteller oder beigetreten)
create or replace function public.urlaub_access(uid_ uuid) returns boolean
language sql security definer set search_path = public stable as $$
  select exists(select 1 from public.urlaub_shared s where s.id = uid_ and s.owner = auth.uid())
      or exists(select 1 from public.urlaub_members m where m.urlaub_id = uid_ and m.user_id = auth.uid())
$$;
create or replace function public.urlaub_is_owner(uid_ uuid) returns boolean
language sql security definer set search_path = public stable as $$
  select exists(select 1 from public.urlaub_shared s where s.id = uid_ and s.owner = auth.uid())
$$;

drop policy if exists "us_select" on public.urlaub_shared;
drop policy if exists "us_insert" on public.urlaub_shared;
drop policy if exists "us_update" on public.urlaub_shared;
drop policy if exists "us_delete" on public.urlaub_shared;
-- Ersteller direkt an der Zeile prüfen (sonst schlägt INSERT … RETURNING fehl, weil die Hilfsfunktion die neue Zeile noch nicht sieht)
create policy "us_select" on public.urlaub_shared for select to authenticated using (owner = auth.uid() or public.urlaub_access(id));
create policy "us_insert" on public.urlaub_shared for insert to authenticated with check (owner = auth.uid());
create policy "us_update" on public.urlaub_shared for update to authenticated using (owner = auth.uid() or public.urlaub_access(id)) with check (owner = auth.uid() or public.urlaub_access(id));
create policy "us_delete" on public.urlaub_shared for delete to authenticated using (owner = auth.uid());

drop policy if exists "um_select" on public.urlaub_members;
drop policy if exists "um_update" on public.urlaub_members;
drop policy if exists "um_delete" on public.urlaub_members;
-- Mitglieder sieht, wer selbst Zugriff hat. Eintragen nur über join_urlaub(). Austreten selbst, entfernen durch Ersteller.
create policy "um_select" on public.urlaub_members for select to authenticated using (public.urlaub_access(urlaub_id));
create policy "um_update" on public.urlaub_members for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "um_delete" on public.urlaub_members for delete to authenticated using (user_id = auth.uid() or public.urlaub_is_owner(urlaub_id));

drop policy if exists "uf_all" on public.urlaub_files;
create policy "uf_all" on public.urlaub_files for all to authenticated using (public.urlaub_access(urlaub_id)) with check (public.urlaub_access(urlaub_id));

-- Beitreten mit Code (auch der Ersteller trägt sich so mit seinem Namen ein)
create or replace function public.join_urlaub(p_code text, p_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare uid_ uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select id into uid_ from public.urlaub_shared where code = upper(trim(p_code));
  if uid_ is null then raise exception 'code_not_found'; end if;
  insert into public.urlaub_members(urlaub_id, user_id, name) values (uid_, auth.uid(), coalesce(p_name, ''))
    on conflict (urlaub_id, user_id) do update set name = excluded.name;
  return uid_;
end $$;
revoke all on function public.join_urlaub(text, text) from public;
grant execute on function public.join_urlaub(text, text) to authenticated;
grant execute on function public.urlaub_access(uuid) to authenticated;
grant execute on function public.urlaub_is_owner(uuid) to authenticated;
