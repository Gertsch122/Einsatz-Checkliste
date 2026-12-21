-- Einsatz-Checkliste: Team-Pool (im Supabase SQL Editor ausführen – kann gefahrlos mehrfach ausgeführt werden)
-- Voraussetzung: team-einrichtung.sql wurde schon einmal ausgeführt (Tabelle shared_missions).

create table if not exists public.team_pool (
  name text primary key,
  user_id uuid unique references auth.users(id) on delete set null,
  sort int not null default 100
);
create table if not exists public.team_logins (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  email text not null default '',
  seen_at timestamptz not null default now()
);
create table if not exists public.team_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

insert into public.team_pool(name, sort) values
  ('Mario',1),('Dixi',2),('HP',3),('Junior',4),('Geisi',5),('Gecko',6),
  ('Robert',7),('Bozo',8),('Gertsch',9),('Amti',10),('Heichi',11),('Jenny',12)
on conflict (name) do nothing;

alter table public.team_pool enable row level security;
alter table public.team_logins enable row level security;
alter table public.team_admins enable row level security;
grant select on public.team_pool to authenticated;
grant select, insert, update on public.team_logins to authenticated;
grant select on public.team_admins to authenticated;

create or replace function public.my_pool_name() returns text
language sql security definer set search_path = public stable as $$
  select name from public.team_pool where user_id = auth.uid() limit 1
$$;
create or replace function public.is_team_admin() returns boolean
language sql security definer set search_path = public stable as $$
  select exists(select 1 from public.team_admins where user_id = auth.uid())
$$;
create or replace function public.is_team() returns boolean
language sql security definer set search_path = public stable as $$
  select public.my_pool_name() is not null or public.is_team_admin()
$$;
create or replace function public.team_has_admin() returns boolean
language sql security definer set search_path = public stable as $$
  select exists(select 1 from public.team_admins)
$$;

drop policy if exists "tp_select" on public.team_pool;
drop policy if exists "tl_select" on public.team_logins;
drop policy if exists "tl_insert" on public.team_logins;
drop policy if exists "tl_update" on public.team_logins;
drop policy if exists "ta_select" on public.team_admins;
create policy "tp_select" on public.team_pool for select to authenticated
  using (public.is_team() or user_id = auth.uid());
create policy "tl_select" on public.team_logins for select to authenticated
  using (user_id = auth.uid() or public.is_team_admin());
create policy "tl_insert" on public.team_logins for insert to authenticated
  with check (user_id = auth.uid());
create policy "tl_update" on public.team_logins for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "ta_select" on public.team_admins for select to authenticated
  using (user_id = auth.uid() or public.is_team_admin());

-- Einsätze: alle im Team sehen alles, bearbeiten nur Eingetragene (und der Ersteller), löschen nur der Ersteller
drop policy if exists "sm_select" on public.shared_missions;
drop policy if exists "sm_insert" on public.shared_missions;
drop policy if exists "sm_update" on public.shared_missions;
drop policy if exists "sm_delete" on public.shared_missions;
create policy "sm_select" on public.shared_missions for select to authenticated
  using (owner = auth.uid() or public.is_team());
create policy "sm_insert" on public.shared_missions for insert to authenticated
  with check (owner = auth.uid());
create policy "sm_update" on public.shared_missions for update to authenticated
  using (owner = auth.uid() or (public.my_pool_name() is not null
         and data->'team' @> jsonb_build_array(jsonb_build_object('name', public.my_pool_name()))))
  with check (owner = auth.uid() or public.is_team());
create policy "sm_delete" on public.shared_missions for delete to authenticated
  using (owner = auth.uid());

-- Verwaltung
create or replace function public.claim_admin() returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if exists(select 1 from public.team_admins) then raise exception 'admin_exists'; end if;
  insert into public.team_admins(user_id) values (auth.uid());
  if not exists(select 1 from public.team_pool where user_id = auth.uid()) then
    update public.team_pool set user_id = auth.uid() where name = 'Gertsch' and user_id is null;
  end if;
  return true;
end $$;

create or replace function public.admin_assign(p_name text, p_user uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_team_admin() then raise exception 'not_admin'; end if;
  if p_user is not null then
    update public.team_pool set user_id = null where user_id = p_user and name <> p_name;
  end if;
  update public.team_pool set user_id = p_user where name = p_name;
  if not found then raise exception 'name_not_found'; end if;
  return true;
end $$;

create or replace function public.admin_add_name(p_name text) returns boolean
language plpgsql security definer set search_path = public as $$
declare n text := trim(p_name);
begin
  if not public.is_team_admin() then raise exception 'not_admin'; end if;
  if n = '' then raise exception 'name_empty'; end if;
  if exists(select 1 from public.team_pool where lower(name) = lower(n)) then raise exception 'name_exists'; end if;
  insert into public.team_pool(name, sort) select n, coalesce(max(sort), 0) + 1 from public.team_pool;
  return true;
end $$;

create or replace function public.admin_remove_name(p_name text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_team_admin() then raise exception 'not_admin'; end if;
  delete from public.team_pool where name = p_name and user_id is null;
  if not found then raise exception 'name_assigned'; end if;
  return true;
end $$;

revoke all on function public.claim_admin() from public;
revoke all on function public.admin_assign(text, uuid) from public;
revoke all on function public.admin_add_name(text) from public;
revoke all on function public.admin_remove_name(text) from public;
grant execute on function public.claim_admin() to authenticated;
grant execute on function public.admin_assign(text, uuid) to authenticated;
grant execute on function public.admin_add_name(text) to authenticated;
grant execute on function public.admin_remove_name(text) to authenticated;
grant execute on function public.team_has_admin() to authenticated;
grant execute on function public.my_pool_name() to authenticated;
grant execute on function public.is_team() to authenticated;
grant execute on function public.is_team_admin() to authenticated;
