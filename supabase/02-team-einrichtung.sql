-- Einsatz-Checkliste: Team-Funktion (einmalig im Supabase SQL Editor ausführen)
create table if not exists public.shared_missions (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
  data jsonb not null default '{}',
  version int not null default 1,
  updated_at timestamptz not null default now()
);
create table if not exists public.mission_members (
  mission_id uuid not null references public.shared_missions(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null default '',
  joined_at timestamptz not null default now(),
  primary key (mission_id, user_id)
);
alter table public.shared_missions enable row level security;
alter table public.mission_members enable row level security;
grant select, insert, update, delete on public.shared_missions to authenticated;
grant select, insert, update, delete on public.mission_members to authenticated;

create or replace function public.is_mission_member(mid uuid) returns boolean
language sql security definer set search_path = public stable as $$
  select exists(select 1 from public.mission_members where mission_id = mid and user_id = auth.uid())
$$;

create policy "sm_select" on public.shared_missions for select to authenticated
  using (owner = auth.uid() or public.is_mission_member(id));
create policy "sm_insert" on public.shared_missions for insert to authenticated
  with check (owner = auth.uid());
create policy "sm_update" on public.shared_missions for update to authenticated
  using (owner = auth.uid() or public.is_mission_member(id))
  with check (owner = auth.uid() or public.is_mission_member(id));
create policy "sm_delete" on public.shared_missions for delete to authenticated
  using (owner = auth.uid());

create policy "mm_select" on public.mission_members for select to authenticated
  using (public.is_mission_member(mission_id));
create policy "mm_insert_owner" on public.mission_members for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.shared_missions m where m.id = mission_id and m.owner = auth.uid()));
create policy "mm_update_self" on public.mission_members for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "mm_delete" on public.mission_members for delete to authenticated
  using (user_id = auth.uid() or exists (select 1 from public.shared_missions m where m.id = mission_id and m.owner = auth.uid()));

create or replace function public.join_mission(p_code text, p_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare mid uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select id into mid from public.shared_missions where code = upper(trim(p_code));
  if mid is null then raise exception 'code_not_found'; end if;
  insert into public.mission_members(mission_id, user_id, name) values (mid, auth.uid(), coalesce(p_name, ''))
    on conflict (mission_id, user_id) do update set name = excluded.name;
  return mid;
end $$;
revoke all on function public.join_mission(text, text) from public;
grant execute on function public.join_mission(text, text) to authenticated;
grant execute on function public.is_mission_member(uuid) to authenticated;
