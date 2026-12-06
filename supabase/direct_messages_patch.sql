-- My Social direct-message request and idempotency patch
-- Run once in Supabase SQL Editor AFTER schema.sql and privacy_relationships.sql.
begin;

create or replace function public.create_conversation(other_user uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  new_conversation uuid;
  preference text;
  allowed_now boolean;
begin
  if auth.uid() is null or other_user is null or other_user = auth.uid() then
    raise exception 'A valid other participant is required';
  end if;
  if not exists (select 1 from public.profiles where id = other_user) then
    raise exception 'Account not found';
  end if;
  if public.is_blocked_between(auth.uid(), other_user) then
    raise exception 'Messaging is unavailable for this account';
  end if;

  -- Reuse an existing one-to-one thread rather than creating duplicates.
  select c.id into new_conversation
  from public.conversations c
  join public.conversation_members mine
    on mine.conversation_id = c.id and mine.user_id = auth.uid()
  join public.conversation_members theirs
    on theirs.conversation_id = c.id and theirs.user_id = other_user
  where c.status in ('pending', 'accepted')
    and (select count(*) from public.conversation_members all_members
         where all_members.conversation_id = c.id) = 2
  order by c.created_at desc
  limit 1;

  if new_conversation is not null then
    return new_conversation;
  end if;

  select coalesce(allow_message_from, 'everyone')
    into preference from public.profiles where id = other_user;

  allowed_now := preference = 'everyone'
    or (preference = 'following' and exists (
      select 1 from public.follows f
      where f.follower_id = other_user and f.following_id = auth.uid()
        and f.status = 'accepted'
    ))
    or (preference = 'mutual' and exists (
      select 1 from public.follows a
      where a.follower_id = auth.uid() and a.following_id = other_user and a.status = 'accepted'
    ) and exists (
      select 1 from public.follows b
      where b.follower_id = other_user and b.following_id = auth.uid() and b.status = 'accepted'
    ));

  insert into public.conversations(status, requested_by)
  values (case when allowed_now then 'accepted' else 'pending' end, auth.uid())
  returning id into new_conversation;

  insert into public.conversation_members(conversation_id, user_id)
  values (new_conversation, auth.uid()), (new_conversation, other_user);

  return new_conversation;
end;
$$;

create or replace function public.respond_message_request(
  target_conversation uuid,
  accept_request boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if not public.is_conversation_member(target_conversation) then
    raise exception 'Conversation not found';
  end if;

  if exists (
    select 1 from public.conversations
    where id = target_conversation and requested_by = auth.uid()
  ) then
    raise exception 'Only the recipient can respond to this request';
  end if;

  update public.conversations
  set status = case when accept_request then 'accepted' else 'declined' end
  where id = target_conversation and status = 'pending';

  if not found then
    raise exception 'This message request is no longer pending';
  end if;
end;
$$;

revoke all on function public.create_conversation(uuid) from public;
revoke all on function public.respond_message_request(uuid, boolean) from public;
grant execute on function public.create_conversation(uuid) to authenticated;
grant execute on function public.respond_message_request(uuid, boolean) to authenticated;

-- The app listens for accepted/declined request changes as well as new messages.
do $$
begin
  alter publication supabase_realtime add table public.conversations;
exception when duplicate_object then null;
when undefined_object then
  raise notice 'Enable supabase_realtime for public.conversations in Supabase.';
end $$;

commit;
