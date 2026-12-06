-- My Social production feature foundation
-- Run AFTER schema.sql, privacy_relationships.sql and notifications.sql.
begin;

-- Store media metadata for uploaded post/story files.
alter table public.posts
  add column if not exists media_type text not null default 'image'
    check (media_type in ('image','video'));
alter table public.stories
  add column if not exists media_type text not null default 'image'
    check (media_type in ('image','video'));

-- Durable saves (never stored only in the browser).
create table if not exists public.saved_posts (
  user_id uuid not null references auth.users(id) on delete cascade,
  post_id uuid not null references public.posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);
alter table public.saved_posts enable row level security;
drop policy if exists "Users manage their saved posts" on public.saved_posts;
create policy "Users manage their saved posts" on public.saved_posts
  for all to authenticated using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
grant select, insert, delete on public.saved_posts to authenticated;

-- Story views, one view per account per story.
create table if not exists public.story_views (
  story_id uuid not null references public.stories(id) on delete cascade,
  viewer_id uuid not null references auth.users(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key (story_id, viewer_id)
);
alter table public.story_views enable row level security;
drop policy if exists "Story owners see views" on public.story_views;
create policy "Story owners see views" on public.story_views
  for select to authenticated using (
    exists (select 1 from public.stories s where s.id = story_id and s.user_id = auth.uid())
  );
drop policy if exists "Users record their own story views" on public.story_views;
create policy "Users record their own story views" on public.story_views
  for insert to authenticated with check (
    auth.uid() = viewer_id
    and exists (select 1 from public.stories s where s.id = story_id and s.user_id <> auth.uid() and s.expires_at > now())
  );
grant select, insert on public.story_views to authenticated;

-- Message receipts and media support.
alter table public.messages
  add column if not exists read_at timestamptz,
  add column if not exists media_url text,
  add column if not exists message_type text not null default 'text'
    check (message_type in ('text','image','video','file'));
alter table public.messages alter column body drop not null;
alter table public.messages drop constraint if exists messages_body_check;
alter table public.messages add constraint messages_content_check
  check (
    (coalesce(char_length(body),0) between 1 and 10000)
    or media_url is not null
  );

-- Notifications for comments as well as existing activity types.
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('like','comment','follow','follow_request','follow_accepted','message','story_view'));

create or replace function public.capture_comment_notification()
returns trigger language plpgsql security definer set search_path = public
as $$
declare
  owner_id uuid;
  actor_handle text;
  actor_name text;
  actor_avatar text;
begin
  select user_id into owner_id from public.posts where id = new.post_id;
  if owner_id is null or owner_id = new.user_id then return new; end if;
  select coalesce(username,''), coalesce(display_name,''), coalesce(avatar_url,'')
    into actor_handle, actor_name, actor_avatar
  from public.profiles where id = new.user_id;
  insert into public.notifications(
    recipient_id, actor_id, actor_username, actor_display_name,
    actor_avatar_url, type, post_ref, metadata
  ) values (
    owner_id, new.user_id, coalesce(actor_handle,''), coalesce(actor_name,''),
    coalesce(actor_avatar,''), 'comment', new.post_id::text,
    jsonb_build_object('comment_id', new.id, 'body', left(new.body, 180))
  );
  return new;
end;
$$;
drop trigger if exists comments_activity_notification_insert on public.comments;
create trigger comments_activity_notification_insert
after insert on public.comments for each row
execute function public.capture_comment_notification();

revoke all on function public.capture_comment_notification() from public;

-- Public media URLs are readable; uploads/deletes are restricted to the owning account.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'social-media', 'social-media', true, 209715200,
  array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Social media is publicly readable" on storage.objects;
create policy "Social media is publicly readable" on storage.objects
  for select using (bucket_id = 'social-media');

drop policy if exists "Users upload their own social media" on storage.objects;
create policy "Users upload their own social media" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'social-media' and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users update their own social media" on storage.objects;
create policy "Users update their own social media" on storage.objects
  for update to authenticated using (
    bucket_id = 'social-media' and (storage.foldername(name))[1] = auth.uid()::text
  ) with check (
    bucket_id = 'social-media' and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users delete their own social media" on storage.objects;
create policy "Users delete their own social media" on storage.objects
  for delete to authenticated using (
    bucket_id = 'social-media' and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Realtime publications. Ignore already-added tables.
do $$
begin
  alter publication supabase_realtime add table public.saved_posts;
exception when duplicate_object then null;
when undefined_object then raise notice 'Enable supabase_realtime publication in the dashboard.';
end $$;

do $$
begin
  alter publication supabase_realtime add table public.story_views;
exception when duplicate_object then null;
when undefined_object then raise notice 'Enable supabase_realtime publication in the dashboard.';
end $$;

commit;
