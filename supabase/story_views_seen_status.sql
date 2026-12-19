-- Allow signed-in viewers to read only their own story-view records.
-- Story owners retain access through the existing "Story owners see views" policy.
create policy "Viewers can read their own story views"
on public.story_views
for select
to authenticated
using ((select auth.uid()) = viewer_id);
