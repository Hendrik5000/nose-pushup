CREATE OR REPLACE FUNCTION public.are_friends(a uuid, b uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT a IS NOT NULL AND b IS NOT NULL AND a <> b
    AND auth.uid() IN (a, b)
    AND EXISTS (
      SELECT 1 FROM public.friendships f
      WHERE f.status = 'accepted'
        AND ((f.requester_id = a AND f.addressee_id = b) OR (f.requester_id = b AND f.addressee_id = a))
    )
$$;

REVOKE ALL ON FUNCTION public.are_friends(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.are_friends(uuid, uuid) TO authenticated;

-- May the caller write into this conversation right now?
-- Group chats: any member. DMs: member AND still friends with the other member.
CREATE OR REPLACE FUNCTION public.can_post_in_conversation(p_conv uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT COALESCE((
    SELECT CASE
      WHEN NOT EXISTS (
        SELECT 1 FROM public.conversation_members m
        WHERE m.conversation_id = p_conv AND m.user_id = auth.uid()
      ) THEN false
      WHEN c.kind = 'dm' THEN EXISTS (
        SELECT 1 FROM public.conversation_members o
        WHERE o.conversation_id = p_conv AND o.user_id <> auth.uid()
          AND public.are_friends(auth.uid(), o.user_id)
      )
      ELSE true
    END
    FROM public.conversations c WHERE c.id = p_conv
  ), false)
$$;

REVOKE ALL ON FUNCTION public.can_post_in_conversation(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_post_in_conversation(uuid) TO authenticated;

