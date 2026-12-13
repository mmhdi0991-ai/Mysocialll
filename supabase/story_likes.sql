-- Persistent story likes. Requires the story visibility helper created by production_features.sql.
create table if not exists public.story_likes (
  story_id uuid not null references public.stories(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (story_id, user_id)
);

create index if not exists story_likes_user_story_idx
  on public.story_likes (user_id, story_id);

alter table public.story_likes enable row level security;

drop policy if exists "Users can read likes on visible stories" on public.story_likes;
create policy "Users can read likes on visible stories"
  on public.story_likes for select to authenticated
  using (
    exists (
      select 1 from public.stories s
      where s.id = story_likes.story_id
        and s.expires_at > now()
        and public.can_view_story(s.user_id, s.audience)
    )
  );

drop policy if exists "Users like visible stories as themselves" on public.story_likes;
create policy "Users like visible stories as themselves"
  on public.story_likes for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.stories s
      where s.id = story_likes.story_id
        and s.user_id <> (select auth.uid())
        and s.expires_at > now()
        and public.can_view_story(s.user_id, s.audience)
    )
  );

drop policy if exists "Users remove their own story likes" on public.story_likes;
create policy "Users remove their own story likes"
  on public.story_likes for delete to authenticated
  using (user_id = (select auth.uid()));

grant select, insert, delete on public.story_likes to authenticated;

do $$
begin
  alter publication supabase_realtime add table public.story_likes;
exception when duplicate_object then
  null;
when undefined_object then
  raise notice 'supabase_realtime publication not found; enable Realtime for story_likes if needed.';
end $$;
