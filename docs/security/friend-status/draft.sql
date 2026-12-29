-- ALO-104: inactive candidate. Apply only after separate database approval.
-- Existing friendship SELECT policies restrict lookup to either participant.
CREATE TABLE public.friend_statuses (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 120),
  duration_hours integer NOT NULL CHECK (duration_hours IN (1, 4, 24)),
  expires_at timestamptz NOT NULL DEFAULT now()
);

CREATE FUNCTION public.friend_status_expiry()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  NEW.body := pg_catalog.btrim(NEW.body);
  NEW.expires_at := pg_catalog.statement_timestamp() + pg_catalog.make_interval(hours => NEW.duration_hours);
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.friend_status_expiry() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER friend_status_expiry_trg BEFORE INSERT OR UPDATE ON public.friend_statuses
FOR EACH ROW EXECUTE FUNCTION public.friend_status_expiry();

ALTER TABLE public.friend_statuses ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.friend_statuses FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, DELETE ON public.friend_statuses TO authenticated;
GRANT INSERT (user_id, body, duration_hours), UPDATE (body, duration_hours) ON public.friend_statuses TO authenticated;

CREATE POLICY friend_status_read ON public.friend_statuses FOR SELECT TO authenticated
USING (
  (SELECT auth.uid()) IS NOT NULL
  AND coalesce((SELECT auth.jwt())->>'is_anonymous', 'true') = 'false'
  AND (
    user_id = (SELECT auth.uid())
    OR (expires_at > statement_timestamp() AND EXISTS (
      SELECT 1 FROM public.friendships f
      WHERE f.status = 'accepted'
      AND ((f.requester_id = user_id AND f.addressee_id = (SELECT auth.uid()))
        OR (f.addressee_id = user_id AND f.requester_id = (SELECT auth.uid())))
    ))
  )
);
CREATE POLICY friend_status_insert ON public.friend_statuses FOR INSERT TO authenticated
WITH CHECK (user_id = (SELECT auth.uid()) AND coalesce((SELECT auth.jwt())->>'is_anonymous', 'true') = 'false');
CREATE POLICY friend_status_update ON public.friend_statuses FOR UPDATE TO authenticated
USING (user_id = (SELECT auth.uid()) AND coalesce((SELECT auth.jwt())->>'is_anonymous', 'true') = 'false')
WITH CHECK (user_id = (SELECT auth.uid()) AND coalesce((SELECT auth.jwt())->>'is_anonymous', 'true') = 'false');
CREATE POLICY friend_status_delete ON public.friend_statuses FOR DELETE TO authenticated
USING (user_id = (SELECT auth.uid()) AND coalesce((SELECT auth.jwt())->>'is_anonymous', 'true') = 'false');
