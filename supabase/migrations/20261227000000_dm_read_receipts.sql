-- My Social: recipient-only read receipts for direct messages.
-- Safe additive migration; does not delete or rewrite existing messages.
begin;

alter table public.messages
  add column if not exists read_at timestamptz;

grant update (read_at) on public.messages to authenticated;

drop policy if exists "Recipients mark incoming messages as read" on public.messages;
create policy "Recipients mark incoming messages as read"
  on public.messages
  for update
  to authenticated
  using (
    sender_id <> auth.uid()
    and public.is_conversation_member(conversation_id)
  )
  with check (
    sender_id <> auth.uid()
    and public.is_conversation_member(conversation_id)
  );

create index if not exists messages_unread_conversation_idx
  on public.messages (conversation_id, created_at desc)
  where read_at is null;

commit;
