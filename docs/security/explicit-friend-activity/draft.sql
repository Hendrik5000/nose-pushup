-- INACTIVE DESIGN. Apply only after the reviewed ALO-2027 social draft, explicit
-- release approval and verification on the existing isolated test environment.
-- Existing activity sharing stays unchanged. A new per-workout choice is false by default.
BEGIN;
ALTER TABLE public.activity_shares
  ADD COLUMN include_in_friend_summary boolean NOT NULL DEFAULT false,
  ADD CONSTRAINT friend_summary_requires_friends CHECK (
    NOT include_in_friend_summary OR audience = 'friends'
  );

CREATE SCHEMA alo_2027_private;
REVOKE ALL ON SCHEMA alo_2027_private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA alo_2027_private TO authenticated;

CREATE FUNCTION alo_2027_private.reset_summary_on_audience_change() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.audience IS DISTINCT FROM OLD.audience THEN
    NEW.include_in_friend_summary := false;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER activity_summary_audience_guard
  BEFORE UPDATE OF audience ON public.activity_shares
  FOR EACH ROW EXECUTE FUNCTION alo_2027_private.reset_summary_on_audience_change();
REVOKE ALL ON FUNCTION alo_2027_private.reset_summary_on_audience_change() FROM PUBLIC, anon, authenticated;

CREATE FUNCTION alo_2027_private.set_summary_share(p_workout uuid, p_include boolean)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE me uuid := public.alo_member(); changed integer;
BEGIN
  IF p_include IS NULL THEN RAISE EXCEPTION 'explicit_choice_required' USING ERRCODE = '22023'; END IF;
  UPDATE public.activity_shares s SET include_in_friend_summary = p_include
  WHERE s.workout_id = p_workout AND s.user_id = me AND s.audience = 'friends'
    AND EXISTS (SELECT 1 FROM public.workouts w WHERE w.id = s.workout_id AND w.user_id = me);
  GET DIAGNOSTICS changed = ROW_COUNT;
  IF changed <> 1 THEN RAISE EXCEPTION 'activity_unavailable' USING ERRCODE = '42501'; END IF;
  RETURN p_include;
END $$;

-- Readback is owner-only and returns NULL when the activity is not shared with friends.
CREATE FUNCTION alo_2027_private.summary_choice(p_workout uuid)
RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE me uuid := public.alo_member(); result boolean;
BEGIN
  SELECT s.include_in_friend_summary INTO result FROM public.activity_shares s
    JOIN public.workouts w ON w.id = s.workout_id AND w.user_id = s.user_id
    WHERE s.workout_id = p_workout AND s.user_id = me AND s.audience = 'friends';
  RETURN result;
END $$;

CREATE FUNCTION alo_2027_private.friend_summary(p_days integer, p_friend uuid)
RETURNS TABLE (user_id uuid, sessions bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE me uuid := public.alo_member(); start_at timestamptz;
BEGIN
  IF p_days IS NULL OR p_days NOT IN (1, 7, 30) THEN
    RAISE EXCEPTION 'invalid_period' USING ERRCODE = '22023';
  END IF;
  -- Calendar days in UTC; no client-supplied arbitrary time range.
  start_at := (pg_catalog.date_trunc('day', pg_catalog.timezone('UTC', now())) AT TIME ZONE 'UTC')
    - (p_days - 1) * interval '1 day';
  RETURN QUERY
    SELECT s.user_id, count(*)::bigint
    FROM public.activity_shares s
    JOIN public.workouts w ON w.id = s.workout_id AND w.user_id = s.user_id
    WHERE s.include_in_friend_summary AND s.audience = 'friends'
      AND (p_friend IS NULL OR p_friend = s.user_id)
      AND w.created_at >= start_at AND w.created_at <= now() AND w.count > 0
      AND (s.user_id = me OR (
        NOT public.alo_blocked(me, s.user_id)
        AND EXISTS (SELECT 1 FROM public.friendships f WHERE f.status = 'accepted'
          AND ((f.requester_id = me AND f.addressee_id = s.user_id)
            OR (f.addressee_id = me AND f.requester_id = s.user_id)))
      ))
    GROUP BY s.user_id
    ORDER BY s.user_id
    LIMIT 201; -- caller must display a limit warning instead of incomplete rankings
END $$;

-- Only authenticated, registered accounts can discover this separately deployed feature.
CREATE FUNCTION alo_2027_private.summary_ready() RETURNS integer
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.alo_member();
  RETURN 1;
END $$;

-- Invoker API entry points: private functions still enforce the caller's identity.
CREATE FUNCTION public.friend_activity_summary_ready()
RETURNS integer LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT alo_2027_private.summary_ready()
$$;

CREATE FUNCTION public.set_activity_summary_share(p_workout uuid, p_include boolean)
RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$
  SELECT alo_2027_private.set_summary_share(p_workout, p_include)
$$;
CREATE FUNCTION public.get_activity_summary_choice(p_workout uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT alo_2027_private.summary_choice(p_workout)
$$;
CREATE FUNCTION public.friend_activity_summary(p_days integer, p_friend uuid DEFAULT NULL)
RETURNS TABLE (user_id uuid, sessions bigint)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT * FROM alo_2027_private.friend_summary(p_days, p_friend)
$$;
REVOKE ALL ON FUNCTION alo_2027_private.summary_ready(),
  public.friend_activity_summary_ready(),
  alo_2027_private.set_summary_share(uuid, boolean),
  alo_2027_private.friend_summary(integer, uuid),
  alo_2027_private.summary_choice(uuid),
  public.get_activity_summary_choice(uuid),
  public.set_activity_summary_share(uuid, boolean),
  public.friend_activity_summary(integer, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION alo_2027_private.summary_ready(),
  public.friend_activity_summary_ready(),
  alo_2027_private.set_summary_share(uuid, boolean),
  alo_2027_private.friend_summary(integer, uuid),
  alo_2027_private.summary_choice(uuid),
  public.get_activity_summary_choice(uuid),
  public.set_activity_summary_share(uuid, boolean),
  public.friend_activity_summary(integer, uuid) TO authenticated;
COMMIT;
