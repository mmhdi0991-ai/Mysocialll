-- Direct messages + notifications performance.
-- Run once in the Supabase SQL editor. Safe to run again.

-- Newest message per conversation, in one round trip.
-- SECURITY INVOKER keeps the existing RLS rules: users only get messages from their own chats.
create or replace function public.inbox_last_messages(conversation_ids uuid[])
returns table (id uuid, conversation_id uuid, sender_id uuid, body text, created_at timestamptz)
language sql
stable
security invoker
set search_path = public
as $$
  select distinct on (m.conversation_id)
    m.id, m.conversation_id, m.sender_id, m.body, m.created_at
  from public.messages m
  where m.conversation_id = any (conversation_ids)
  order by m.conversation_id, m.created_at desc;
$$;

grant execute on function public.inbox_last_messages(uuid[]) to authenticated;

-- Index for "latest messages of a conversation" (the chat history query).
create index if not exists messages_conversation_created_desc_idx
  on public.messages (conversation_id, created_at desc);
