-- Enforce mutual accepted follows for private-profile posts and follower-only stories.
-- Public-profile posts and public-audience stories remain public as configured.

CREATE OR REPLACE FUNCTION public.can_view_profile_content(owner uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT auth.uid() = owner
    OR (
      NOT public.is_blocked_between(auth.uid(), owner)
      AND EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = owner AND p.is_private = false
      )
    )
    OR (
      NOT public.is_blocked_between(auth.uid(), owner)
      AND EXISTS (
        SELECT 1
        FROM public.follows outgoing
        JOIN public.follows incoming
          ON incoming.follower_id = outgoing.following_id
         AND incoming.following_id = outgoing.follower_id
        WHERE outgoing.follower_id = auth.uid()
          AND outgoing.following_id = owner
          AND outgoing.status = 'accepted'
          AND incoming.status = 'accepted'
      )
    );
$function$;

CREATE OR REPLACE FUNCTION public.can_view_story(story_owner uuid, story_audience text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT auth.uid() = story_owner
    OR (
      NOT public.is_blocked_between(auth.uid(), story_owner)
      AND NOT EXISTS (
        SELECT 1 FROM public.hidden_stories h
        WHERE h.owner_id = story_owner
          AND h.hidden_user_id = auth.uid()
      )
      AND (
        (
          story_audience = 'public'
          AND EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = story_owner AND p.is_private = false
          )
        )
        OR
        (
          story_audience = 'followers'
          AND EXISTS (
            SELECT 1
            FROM public.follows outgoing
            JOIN public.follows incoming
              ON incoming.follower_id = outgoing.following_id
             AND incoming.following_id = outgoing.follower_id
            WHERE outgoing.follower_id = auth.uid()
              AND outgoing.following_id = story_owner
              AND outgoing.status = 'accepted'
              AND incoming.status = 'accepted'
          )
        )
        OR
        (
          story_audience = 'close_friends'
          AND EXISTS (
            SELECT 1 FROM public.close_friends c
            WHERE c.owner_id = story_owner
              AND c.friend_id = auth.uid()
          )
        )
      )
    );
$function$;
