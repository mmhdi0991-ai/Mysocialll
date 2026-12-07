-- My Social social-core upgrade
-- Apply once in Supabase SQL Editor. Safe to re-run.
begin;

alter table public.posts
  add column if not exists media_type text not null default 'image',
  add column if not exists thumbnail_url text;
alter table public.stories
  add column if not exists media_type text not null default 'image',
  add column if not exists audience text not null default 'followers',
  add column if not exists thumbnail_url text,
  add column if not exists expires_at timestamptz not null default (now() + interval '24 hours');

alter table public.posts drop constraint if exists posts_media_type_check;
alter table public.posts add constraint posts_media_type_check check (media_type in ('image','video'));
alter table public.stories drop constraint if exists stories_media_type_check;
alter table public.stories add constraint stories_media_type_check check (media_type in ('image','video'));
alter table public.stories drop constraint if exists stories_audience_check;
alter table public.stories add constraint stories_audience_check check (audience in ('public','followers','close_friends'));

create index if not exists posts_created_at_desc_idx on public.posts(created_at desc);
create index if not exists stories_owner_expiry_idx on public.stories(user_id, expires_at desc);

-- Expired stories remain stored and visible only to their owner (archive).
drop policy if exists "Stories visible according to audience" on public.stories;
drop policy if exists "Unexpired stories are publicly readable" on public.stories;
create policy "Stories visible according to audience and archive owner"
  on public.stories for select
  using (auth.uid() = user_id or (expires_at > now() and public.can_view_story(user_id, audience)));

create table if not exists public.story_views (
  story_id uuid not null references public.stories(id) on delete cascade,
  viewer_id uuid not null references auth.users(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key (story_id, viewer_id)
);
create index if not exists story_views_story_viewed_idx on public.story_views(story_id, viewed_at desc);
alter table public.story_views enable row level security;
drop policy if exists "Story owners see views" on public.story_views;
create policy "Story owners see views" on public.story_views for select to authenticated
  using (exists (select 1 from public.stories s where s.id = story_id and s.user_id = auth.uid()));
drop policy if exists "Users record their own story views" on public.story_views;
create policy "Users record their own story views" on public.story_views for insert to authenticated
  with check (auth.uid() = viewer_id and exists (
    select 1 from public.stories s where s.id = story_id and s.user_id <> auth.uid() and s.expires_at > now()
  ));
grant select, insert on public.story_views to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('social-media', 'social-media', true, 209715200,
  array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','video/quicktime'])
on conflict (id) do update set public = true, file_size_limit = 209715200, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Social media is publicly readable" on storage.objects;
create policy "Social media is publicly readable" on storage.objects for select using (bucket_id = 'social-media');
drop policy if exists "Users upload their own social media" on storage.objects;
create policy "Users upload their own social media" on storage.objects for insert to authenticated
  with check (bucket_id = 'social-media' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "Users update their own social media" on storage.objects;
create policy "Users update their own social media" on storage.objects for update to authenticated
  using (bucket_id = 'social-media' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'social-media' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "Users delete their own social media" on storage.objects;
create policy "Users delete their own social media" on storage.objects for delete to authenticated
  using (bucket_id = 'social-media' and (storage.foldername(name))[1] = auth.uid()::text);

create table if not exists public.blocked_users (
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
alter table public.blocked_users enable row level security;
drop policy if exists "Users manage their blocks" on public.blocked_users;
create policy "Users manage their blocks" on public.blocked_users for all to authenticated
  using (auth.uid() = blocker_id) with check (auth.uid() = blocker_id);
grant select, insert, delete on public.blocked_users to authenticated;

commit;
