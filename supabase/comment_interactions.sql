-- Run after setup.sql in Supabase SQL Editor.
begin;

alter table public.comments add column if not exists reply_to_id uuid;
create unique index if not exists comments_id_post_id_key on public.comments (id, post_id);
create index if not exists comments_reply_to_idx on public.comments (reply_to_id);

alter table public.comments drop constraint if exists comments_reply_same_post_fkey;
alter table public.comments
  add constraint comments_reply_same_post_fkey
  foreign key (reply_to_id, post_id) references public.comments (id, post_id)
  on delete set null (reply_to_id);

create table if not exists public.comment_likes (
  comment_id uuid not null references public.comments(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key (comment_id, user_id)
);

alter table public.comment_likes enable row level security;
revoke all on public.comment_likes from public, anon, authenticated;
grant select, insert, delete on public.comment_likes to authenticated;

drop policy if exists comment_likes_read on public.comment_likes;
create policy comment_likes_read on public.comment_likes for select to authenticated using (true);
drop policy if exists comment_likes_insert_own on public.comment_likes;
create policy comment_likes_insert_own on public.comment_likes for insert to authenticated
  with check ((select auth.uid()) = user_id);
drop policy if exists comment_likes_delete_own on public.comment_likes;
create policy comment_likes_delete_own on public.comment_likes for delete to authenticated
  using ((select auth.uid()) = user_id);

commit;
