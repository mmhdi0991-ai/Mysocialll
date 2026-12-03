-- My Social privacy and relationship foundation
-- Apply once in Supabase SQL Editor. Existing accounts become private by default.
begin;

alter table public.profiles
  add column if not exists is_private boolean not null default true,
  add column if not exists allow_message_from text not null default 'everyone'
    check (allow_message_from in ('everyone','following','mutual'));

alter table public.follows
  add column if not exists status text not null default 'accepted'
    check (status in ('pending','accepted'));

create table if not exists public.close_friends (
  owner_id uuid not null references auth.users(id) on delete cascade,
  friend_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (owner_id, friend_id),
  check (owner_id <> friend_id)
);

create table if not exists public.blocked_users (
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create table if not exists public.hidden_stories (
  owner_id uuid not null references auth.users(id) on delete cascade,
  hidden_user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (owner_id, hidden_user_id),
  check (owner_id <> hidden_user_id)
);

alter table public.stories
  add column if not exists audience text not null default 'followers'
    check (audience in ('public','followers','close_friends'));

alter table public.conversations
  add column if not exists status text not null default 'accepted'
    check (status in ('pending','accepted','declined')),
  add column if not exists requested_by uuid references auth.users(id) on delete set null;

alter table public.close_friends enable row level security;
alter table public.blocked_users enable row level security;
alter table public.hidden_stories enable row level security;

drop policy if exists "Users manage their close friends" on public.close_friends;
create policy "Users manage their close friends" on public.close_friends
  for all to authenticated using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
drop policy if exists "Users manage their blocks" on public.blocked_users;
create policy "Users manage their blocks" on public.blocked_users
  for all to authenticated using (auth.uid() = blocker_id) with check (auth.uid() = blocker_id);
drop policy if exists "Users manage hidden stories" on public.hidden_stories;
create policy "Users manage hidden stories" on public.hidden_stories
  for all to authenticated using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

create or replace function public.is_blocked_between(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.blocked_users
    where (blocker_id = a and blocked_id = b)
       or (blocker_id = b and blocked_id = a)
  );
$$;

create or replace function public.can_view_profile_content(owner uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select auth.uid() = owner
    or (
      not public.is_blocked_between(auth.uid(), owner)
      and exists (select 1 from public.profiles p where p.id = owner and p.is_private = false)
    )
    or (
      not public.is_blocked_between(auth.uid(), owner)
      and exists (select 1 from public.follows f
        where f.follower_id = auth.uid() and f.following_id = owner and f.status = 'accepted')
    );
$$;

create or replace function public.can_view_story(story_owner uuid, story_audience text)
returns boolean language sql stable security definer set search_path = public
as $$
  select auth.uid() = story_owner
    or (
      not public.is_blocked_between(auth.uid(), story_owner)
      and not exists (select 1 from public.hidden_stories h
        where h.owner_id = story_owner and h.hidden_user_id = auth.uid())
      and (
        (story_audience = 'public' and exists (
          select 1 from public.profiles p where p.id = story_owner and p.is_private = false
        ))
        or (story_audience = 'followers' and exists (
          select 1 from public.follows f where f.follower_id = auth.uid()
            and f.following_id = story_owner and f.status = 'accepted'
        ))
        or (story_audience = 'close_friends' and exists (
          select 1 from public.close_friends c where c.owner_id = story_owner and c.friend_id = auth.uid()
        ))
      )
    );
$$;

revoke all on function public.is_blocked_between(uuid,uuid) from public;
revoke all on function public.can_view_profile_content(uuid) from public;
revoke all on function public.can_view_story(uuid,text) from public;
grant execute on function public.is_blocked_between(uuid,uuid) to anon, authenticated;
grant execute on function public.can_view_profile_content(uuid) to anon, authenticated;
grant execute on function public.can_view_story(uuid,text) to anon, authenticated;

drop policy if exists "Posts are publicly readable" on public.posts;
drop policy if exists "Posts visible according to account privacy" on public.posts;
create policy "Posts visible according to account privacy" on public.posts
  for select using (public.can_view_profile_content(user_id));

drop policy if exists "Unexpired stories are publicly readable" on public.stories;
drop policy if exists "Stories visible according to audience" on public.stories;
create policy "Stories visible according to audience" on public.stories
  for select using (expires_at > now() and public.can_view_story(user_id, audience));

drop policy if exists "Users follow as themselves" on public.follows;
drop policy if exists "Users unfollow as themselves" on public.follows;
create policy "Users can remove a follow relationship" on public.follows
  for delete to authenticated using (auth.uid() = follower_id or auth.uid() = following_id);
create policy "Users follow as themselves" on public.follows
  for insert to authenticated with check (
    auth.uid() = follower_id
    and not public.is_blocked_between(follower_id, following_id)
    and (
      status = 'pending'
      or exists (select 1 from public.profiles p where p.id = following_id and p.is_private = false)
    )
  );

create or replace function public.request_follow(target_user uuid)
returns text language plpgsql security definer set search_path = public
as $$
declare target_private boolean;
begin
  if auth.uid() is null or target_user is null or target_user = auth.uid() then
    raise exception 'Invalid follow target';
  end if;
  if public.is_blocked_between(auth.uid(), target_user) then
    raise exception 'This account is unavailable';
  end if;
  select is_private into target_private from public.profiles where id = target_user;
  if not found then raise exception 'Account not found'; end if;
  insert into public.follows(follower_id, following_id, status)
  values (auth.uid(), target_user, case when target_private then 'pending' else 'accepted' end)
  on conflict (follower_id, following_id)
  do update set status = excluded.status;
  return case when target_private then 'pending' else 'accepted' end;
end;
$$;

create or replace function public.respond_follow_request(requester uuid, accept_request boolean)
returns void language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if accept_request then
    update public.follows set status = 'accepted'
    where follower_id = requester and following_id = auth.uid() and status = 'pending';
  else
    delete from public.follows
    where follower_id = requester and following_id = auth.uid() and status = 'pending';
  end if;
end;
$$;

create or replace function public.create_conversation(other_user uuid)
returns uuid language plpgsql security definer set search_path = public
as $$
declare new_conversation uuid; preference text; allowed_now boolean;
begin
  if auth.uid() is null or other_user is null or other_user = auth.uid() then
    raise exception 'A valid other participant is required';
  end if;
  if public.is_blocked_between(auth.uid(), other_user) then
    raise exception 'Messaging is unavailable for this account';
  end if;
  select allow_message_from into preference from public.profiles where id = other_user;
  if not found then raise exception 'Account not found'; end if;
  allowed_now := preference = 'everyone'
    or (preference = 'following' and exists (
      select 1 from public.follows f where f.follower_id = other_user
        and f.following_id = auth.uid() and f.status = 'accepted'
    ))
    or (preference = 'mutual' and exists (
      select 1 from public.follows a where a.follower_id = auth.uid()
        and a.following_id = other_user and a.status = 'accepted'
    ) and exists (
      select 1 from public.follows b where b.follower_id = other_user
        and b.following_id = auth.uid() and b.status = 'accepted'
    ));
  insert into public.conversations(status, requested_by)
    values (case when allowed_now then 'accepted' else 'pending' end, auth.uid())
    returning id into new_conversation;
  insert into public.conversation_members(conversation_id,user_id)
    values (new_conversation,auth.uid()),(new_conversation,other_user);
  return new_conversation;
end;
$$;

create or replace function public.respond_message_request(target_conversation uuid, accept_request boolean)
returns void language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_conversation_member(target_conversation) then
    raise exception 'Conversation not found';
  end if;
  if exists (select 1 from public.conversations c
    where c.id = target_conversation and c.requested_by = auth.uid()) then
    raise exception 'Only the recipient can respond';
  end if;
  update public.conversations set status = case when accept_request then 'accepted' else 'declined' end
  where id = target_conversation and status = 'pending';
end;
$$;

drop policy if exists "Members can read messages" on public.messages;
create policy "Members can read messages" on public.messages
  for select to authenticated using (
    public.is_conversation_member(conversation_id)
    and not exists (
      select 1 from public.conversation_members mine
      join public.conversation_members theirs on theirs.conversation_id = mine.conversation_id
      where mine.conversation_id = messages.conversation_id
        and mine.user_id = auth.uid() and theirs.user_id <> auth.uid()
        and public.is_blocked_between(mine.user_id, theirs.user_id)
    )
    and exists (select 1 from public.conversations c where c.id = conversation_id and c.status = 'accepted')
  );
drop policy if exists "Members send messages as themselves" on public.messages;
create policy "Members send messages as themselves" on public.messages
  for insert to authenticated with check (
    auth.uid() = sender_id and public.is_conversation_member(conversation_id)
    and not exists (
      select 1 from public.conversation_members mine
      join public.conversation_members theirs on theirs.conversation_id = mine.conversation_id
      where mine.conversation_id = messages.conversation_id
        and mine.user_id = auth.uid() and theirs.user_id <> auth.uid()
        and public.is_blocked_between(mine.user_id, theirs.user_id)
    )
    and exists (select 1 from public.conversations c where c.id = conversation_id and c.status = 'accepted')
  );

revoke all on function public.request_follow(uuid) from public;
revoke all on function public.respond_follow_request(uuid,boolean) from public;
revoke all on function public.respond_message_request(uuid,boolean) from public;
grant execute on function public.request_follow(uuid) to authenticated;
grant execute on function public.respond_follow_request(uuid,boolean) to authenticated;
grant execute on function public.respond_message_request(uuid,boolean) to authenticated;

commit;
