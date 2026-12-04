-- =====================================================================
-- Wanderlust – thiết lập Supabase (chạy MỘT LẦN trong SQL Editor)
-- Supabase Dashboard -> SQL Editor -> New query -> dán toàn bộ file -> Run
-- Sau đó chạy friends.sql để bật tính năng kết bạn.
-- =====================================================================

-- 1) Bảng dữ liệu --------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default 'Người dùng',
  bio text default '',
  city text default '',
  avatar_url text,
  cover_url text,
  created_at timestamptz not null default now()
);

alter table public.profiles add column if not exists cover_url text;

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  content text not null,
  destination text not null,
  category text default 'thiennhien',
  rating int not null default 5 check (rating between 1 and 5),
  travel_date date,
  latitude double precision,
  longitude double precision,
  address text,
  images text[] not null default '{}',
  created_at timestamptz not null default now()
);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  content text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.likes (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key (post_id, user_id)
);

create index if not exists idx_posts_created on public.posts (created_at desc);
create index if not exists idx_comments_post on public.comments (post_id);

-- 2) Tự tạo hồ sơ khi có tài khoản mới ----------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, name)
  values (new.id, coalesce(nullif(new.raw_user_meta_data->>'name', ''), 'Người dùng'))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 3) Phân quyền (Row Level Security) -----------------------------------
alter table public.profiles enable row level security;
alter table public.posts    enable row level security;
alter table public.comments enable row level security;
alter table public.likes    enable row level security;

-- Ai đã đăng nhập cũng xem được tất cả; chỉ sửa/xóa dữ liệu của chính mình
drop policy if exists "profiles_read" on public.profiles;
create policy "profiles_read" on public.profiles for select to authenticated using (true);
drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles for insert to authenticated with check (auth.uid() = id);
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "posts_read" on public.posts;
create policy "posts_read" on public.posts for select to authenticated using (true);
drop policy if exists "posts_insert_own" on public.posts;
create policy "posts_insert_own" on public.posts for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "posts_update_own" on public.posts;
create policy "posts_update_own" on public.posts for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "posts_delete_own" on public.posts;
create policy "posts_delete_own" on public.posts for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "comments_read" on public.comments;
create policy "comments_read" on public.comments for select to authenticated using (true);
drop policy if exists "comments_insert_own" on public.comments;
create policy "comments_insert_own" on public.comments for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "comments_delete_own" on public.comments;
create policy "comments_delete_own" on public.comments for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "likes_read" on public.likes;
create policy "likes_read" on public.likes for select to authenticated using (true);
drop policy if exists "likes_insert_own" on public.likes;
create policy "likes_insert_own" on public.likes for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "likes_delete_own" on public.likes;
create policy "likes_delete_own" on public.likes for delete to authenticated using (auth.uid() = user_id);

-- 4) Kho ảnh (Storage) --------------------------------------------------
-- Bucket "photos" công khai (ai có link đều xem được ảnh); chỉ người đã đăng nhập mới được tải lên
insert into storage.buckets (id, name, public)
values ('photos', 'photos', true)
on conflict (id) do nothing;

drop policy if exists "photos_upload" on storage.objects;
create policy "photos_upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'photos');
