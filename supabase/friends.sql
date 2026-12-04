-- Run after setup.sql in the Supabase SQL Editor.
begin;

create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  check (requester_id <> recipient_id)
);

create unique index if not exists friendships_pair_key on public.friendships (
  least(requester_id, recipient_id), greatest(requester_id, recipient_id)
);
create index if not exists friendships_requester_idx on public.friendships (requester_id);
create index if not exists friendships_recipient_idx on public.friendships (recipient_id);

alter table public.friendships enable row level security;
revoke all on public.friendships from public, anon, authenticated;
grant select, delete on public.friendships to authenticated;
grant insert (requester_id, recipient_id), update (status) on public.friendships to authenticated;

drop policy if exists "friendships_read_participant" on public.friendships;
create policy "friendships_read_participant" on public.friendships
  for select to authenticated
  using ((select auth.uid()) in (requester_id, recipient_id));

drop policy if exists "friendships_send_own" on public.friendships;
create policy "friendships_send_own" on public.friendships
  for insert to authenticated
  with check ((select auth.uid()) = requester_id and status = 'pending');

drop policy if exists "friendships_accept_received" on public.friendships;
create policy "friendships_accept_received" on public.friendships
  for update to authenticated
  using ((select auth.uid()) = recipient_id and status = 'pending')
  with check ((select auth.uid()) = recipient_id and status = 'accepted');

drop policy if exists "friendships_delete_participant" on public.friendships;
create policy "friendships_delete_participant" on public.friendships
  for delete to authenticated
  using ((select auth.uid()) in (requester_id, recipient_id));

create or replace function public.search_friend_profiles(search_name text)
returns table (id uuid, name text, city text, avatar_url text)
language sql
stable
security invoker
set search_path = ''
as $$
  select p.id, p.name, p.city, p.avatar_url
  from public.profiles as p
  where p.id <> (select auth.uid())
    and btrim(search_name) <> ''
    and strpos(lower(p.name), lower(btrim(search_name))) > 0
  order by lower(p.name), p.id
  limit 30;
$$;

revoke all on function public.search_friend_profiles(text) from public, anon;
grant execute on function public.search_friend_profiles(text) to authenticated;

notify pgrst, 'reload schema';
commit;
