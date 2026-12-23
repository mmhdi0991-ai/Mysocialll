-- Keep story view reads limited to the story owner and the viewer.
-- Consolidating the SELECT policies avoids duplicate permissive-policy evaluation.
begin;

drop policy if exists "Story owners see views" on public.story_views;
drop policy if exists "Viewers can read their own story views" on public.story_views;

create policy "Story participants can read views"
  on public.story_views
  for select to authenticated
  using (
    exists (
      select 1
      from public.stories s
      where s.id = story_views.story_id
        and (
          s.user_id = (select auth.uid())
          or story_views.viewer_id = (select auth.uid())
        )
    )
  );

create index if not exists story_views_viewer_story_idx
  on public.story_views (viewer_id, story_id);

commit;
