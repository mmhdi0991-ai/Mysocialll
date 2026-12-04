-- My Social persistent activity notifications
-- Run once in Supabase SQL Editor after schema.sql and privacy_relationships.sql.

begin;

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references auth.users(id) on delete cascade,
  actor_id uuid not null references auth.users(id) on delete cascade,
  actor_username text not null default '',
  actor_display_name text not null default '',
  actor_avatar_url text not null default '',
  type text not null check (type in ('like','follow','follow_request','follow_accepted')),
  post_ref text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  check (recipient_id <> actor_id)
);

create index if not exists notifications_recipient_created_idx
  on public.notifications(recipient_id, created_at desc);
create index if not exists notifications_unread_idx
  on public.notifications(recipient_id) where read_at is null;

alter table public.notifications enable row level security;

drop policy if exists "Users read their notifications" on public.notifications;
create policy "Users read their notifications" on public.notifications
  for select to authenticated using (auth.uid() = recipient_id);

drop policy if exists "Users mark their notifications read" on public.notifications;
create policy "Users mark their notifications read" on public.notifications
  for update to authenticated using (auth.uid() = recipient_id)
  with check (auth.uid() = recipient_id);

drop policy if exists "Users create activity notifications as themselves" on public.notifications;
create policy "Users create activity notifications as themselves" on public.notifications
  for insert to authenticated with check (auth.uid() = actor_id and recipient_id <> auth.uid());

grant select, update on public.notifications to authenticated;
grant insert on public.notifications to authenticated;

create or replace function public.capture_follow_notification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  actor uuid;
  recipient uuid;
  event_type text;
  actor_name text;
  actor_handle text;
  actor_avatar text;
begin
  if TG_OP = 'INSERT' then
    actor := NEW.follower_id;
    recipient := NEW.following_id;
    event_type := case when coalesce(NEW.status, 'accepted') = 'pending'
      then 'follow_request' else 'follow' end;
  elsif TG_OP = 'UPDATE' and OLD.status = 'pending' and NEW.status = 'accepted' then
    actor := NEW.following_id;
    recipient := NEW.follower_id;
    event_type := 'follow_accepted';
  else
    return NEW;
  end if;

  if actor = recipient then return NEW; end if;

  select coalesce(username,''), coalesce(display_name,''), coalesce(avatar_url,'')
    into actor_handle, actor_name, actor_avatar
  from public.profiles where id = actor;

  insert into public.notifications(
    recipient_id, actor_id, actor_username, actor_display_name, actor_avatar_url, type
  ) values (
    recipient, actor, coalesce(actor_handle,''), coalesce(actor_name,''),
    coalesce(actor_avatar,''), event_type
  );

  return NEW;
end;
$$;

drop trigger if exists follows_activity_notification_insert on public.follows;
create trigger follows_activity_notification_insert
after insert on public.follows
for each row execute function public.capture_follow_notification();

drop trigger if exists follows_activity_notification_accept on public.follows;
create trigger follows_activity_notification_accept
after update of status on public.follows
for each row execute function public.capture_follow_notification();

create or replace function public.capture_like_notification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  owner_id uuid;
  actor_handle text;
  actor_name text;
  actor_avatar text;
begin
  select user_id into owner_id from public.posts where id = NEW.post_id;
  if owner_id is null or owner_id = NEW.user_id then return NEW; end if;

  select coalesce(username,''), coalesce(display_name,''), coalesce(avatar_url,'')
    into actor_handle, actor_name, actor_avatar
  from public.profiles where id = NEW.user_id;

  insert into public.notifications(
    recipient_id, actor_id, actor_username, actor_display_name, actor_avatar_url, type, post_ref
  ) values (
    owner_id, NEW.user_id, coalesce(actor_handle,''), coalesce(actor_name,''),
    coalesce(actor_avatar,''), 'like', NEW.post_id::text
  );

  return NEW;
end;
$$;

drop trigger if exists likes_activity_notification_insert on public.likes;
create trigger likes_activity_notification_insert
after insert on public.likes
for each row execute function public.capture_like_notification();

revoke all on function public.capture_follow_notification() from public;
revoke all on function public.capture_like_notification() from public;

do $$
begin
  alter publication supabase_realtime add table public.notifications;
exception when duplicate_object then
  null;
when undefined_object then
  raise notice 'Enable notifications in the supabase_realtime publication if realtime is required.';
end $$;

commit;
