BEGIN;

CREATE TABLE public.darts_duel_rooms (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  join_code_hash text UNIQUE,
  host_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  -- Either participant deleting their account removes only their private duel room.
  guest_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'waiting'
    CHECK (status IN ('waiting', 'active', 'finished', 'cancelled', 'expired')),
  host_remaining integer NOT NULL DEFAULT 301 CHECK (host_remaining BETWEEN 0 AND 301),
  guest_remaining integer NOT NULL DEFAULT 301 CHECK (guest_remaining BETWEEN 0 AND 301),
  turn_user_id uuid NOT NULL,
  winner_id uuid,
  host_visits jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (pg_catalog.jsonb_typeof(host_visits) = 'array'),
  guest_visits jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (pg_catalog.jsonb_typeof(guest_visits) = 'array'),
  last_visit jsonb,
  version integer NOT NULL DEFAULT 0 CHECK (version >= 0),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  expires_at timestamptz NOT NULL DEFAULT (pg_catalog.clock_timestamp() + interval '15 minutes'),
  CONSTRAINT darts_duel_not_self CHECK (guest_id IS NULL OR guest_id <> host_id),
  CONSTRAINT darts_duel_turn_is_participant CHECK (
    turn_user_id = host_id OR (guest_id IS NOT NULL AND turn_user_id = guest_id)
  ),
  CONSTRAINT darts_duel_winner_is_participant CHECK (
    winner_id IS NULL OR winner_id = host_id OR winner_id = guest_id
  ),
  CONSTRAINT darts_duel_terminal_winner_shape CHECK ((status = 'finished') = (winner_id IS NOT NULL)),
  CONSTRAINT darts_duel_room_shape CHECK (
    (status = 'waiting' AND guest_id IS NULL AND join_code_hash IS NOT NULL)
    OR (status IN ('active', 'finished') AND guest_id IS NOT NULL AND join_code_hash IS NULL)
    OR (status IN ('cancelled', 'expired') AND join_code_hash IS NULL)
  ),
  CONSTRAINT darts_duel_expiry_after_creation CHECK (expires_at > created_at)
);

CREATE INDEX darts_duel_rooms_host_recent_idx
  ON public.darts_duel_rooms (host_id, created_at DESC);
CREATE INDEX darts_duel_rooms_guest_recent_idx
  ON public.darts_duel_rooms (guest_id, created_at DESC)
  WHERE guest_id IS NOT NULL;

CREATE TABLE public.darts_duel_join_attempts (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  window_started_at timestamptz NOT NULL,
  attempt_count integer NOT NULL CHECK (attempt_count > 0)
);

ALTER TABLE public.darts_duel_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.darts_duel_join_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.darts_duel_rooms FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON TABLE public.darts_duel_join_attempts FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.darts_duel_rooms TO authenticated;

CREATE POLICY darts_duel_rooms_participant_select
  ON public.darts_duel_rooms
  FOR SELECT TO authenticated
  USING (
    (host_id = (SELECT auth.uid()) OR guest_id = (SELECT auth.uid()))
    AND public.has_global_role('admin')
  );

CREATE FUNCTION public.darts_duel_room_snapshot(p_room_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT pg_catalog.jsonb_build_object(
    'id', room.id,
    'status', room.status,
    'host_id', room.host_id,
    'guest_id', room.guest_id,
    'host_remaining', room.host_remaining,
    'guest_remaining', room.guest_remaining,
    'turn_user_id', room.turn_user_id,
    'winner_id', room.winner_id,
    'host_visits', room.host_visits,
    'guest_visits', room.guest_visits,
    'last_visit', room.last_visit,
    'version', room.version,
    'expires_at', room.expires_at
  )
  FROM public.darts_duel_rooms AS room
  WHERE room.id = p_room_id;
$function$;

CREATE FUNCTION public.create_darts_duel_room()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  me uuid := auth.uid();
  v_now timestamptz := pg_catalog.clock_timestamp();
  v_attempt integer;
  v_code text;
  v_room_id uuid;
BEGIN
  IF me IS NULL OR COALESCE(auth.jwt() ->> 'is_anonymous', 'false') = 'true'
    OR NOT COALESCE(public.has_global_role('admin'), false) THEN
    RAISE EXCEPTION 'Admin account required' USING ERRCODE = '42501';
  END IF;

  FOR v_attempt IN 1..5 LOOP
    v_code := pg_catalog.upper(pg_catalog.substr(
      pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', ''), 1, 8
    ));
    BEGIN
      INSERT INTO public.darts_duel_rooms (
        join_code_hash, host_id, turn_user_id, created_at, updated_at, expires_at
      ) VALUES (
        pg_catalog.md5(v_code), me, me, v_now, v_now, v_now + interval '15 minutes'
      ) RETURNING id INTO v_room_id;
      EXIT;
    EXCEPTION WHEN unique_violation THEN
      IF v_attempt = 5 THEN RAISE; END IF;
    END;
  END LOOP;

  RETURN pg_catalog.jsonb_build_object(
    'status', 'created',
    'code', v_code,
    'room', public.darts_duel_room_snapshot(v_room_id)
  );
END;
$function$;

CREATE FUNCTION public.join_darts_duel_room(p_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  me uuid := auth.uid();
  v_now timestamptz := pg_catalog.clock_timestamp();
  v_attempt_count integer;
  v_room public.darts_duel_rooms%ROWTYPE;
BEGIN
  IF me IS NULL OR COALESCE(auth.jwt() ->> 'is_anonymous', 'false') = 'true'
    OR NOT COALESCE(public.has_global_role('admin'), false) THEN
    RAISE EXCEPTION 'Admin account required' USING ERRCODE = '42501';
  END IF;
  IF p_code IS NULL OR p_code !~ '^[0-9A-F]{8}$' THEN
    RETURN pg_catalog.jsonb_build_object('status', 'unavailable');
  END IF;

  INSERT INTO public.darts_duel_join_attempts AS attempts (
    user_id, window_started_at, attempt_count
  ) VALUES (me, v_now, 1)
  ON CONFLICT (user_id) DO UPDATE SET
    window_started_at = CASE
      WHEN attempts.window_started_at <= v_now - interval '1 minute' THEN v_now
      ELSE attempts.window_started_at
    END,
    attempt_count = CASE
      WHEN attempts.window_started_at <= v_now - interval '1 minute' THEN 1
      ELSE attempts.attempt_count + 1
    END
  RETURNING attempts.attempt_count INTO v_attempt_count;
  IF v_attempt_count > 8 THEN
    RETURN pg_catalog.jsonb_build_object('status', 'rate_limited');
  END IF;

  SELECT room.* INTO v_room
  FROM public.darts_duel_rooms AS room
  WHERE room.join_code_hash = pg_catalog.md5(p_code)
    AND room.status = 'waiting'
  FOR UPDATE;
  IF NOT FOUND OR v_room.host_id = me THEN
    RETURN pg_catalog.jsonb_build_object('status', 'unavailable');
  END IF;
  IF v_room.expires_at <= v_now THEN
    UPDATE public.darts_duel_rooms AS room
    SET status = 'expired', join_code_hash = NULL, updated_at = v_now, version = room.version + 1
    WHERE room.id = v_room.id;
    RETURN pg_catalog.jsonb_build_object('status', 'unavailable');
  END IF;

  UPDATE public.darts_duel_rooms AS room
  SET guest_id = me,
      join_code_hash = NULL,
      status = 'active',
      turn_user_id = room.host_id,
      updated_at = v_now,
      expires_at = v_now + interval '2 hours',
      version = room.version + 1
  WHERE room.id = v_room.id
  RETURNING room.* INTO v_room;

  RETURN pg_catalog.jsonb_build_object(
    'status', 'joined',
    'room', public.darts_duel_room_snapshot(v_room.id)
  );
END;
$function$;

CREATE FUNCTION public.get_darts_duel_room(p_room_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  me uuid := auth.uid();
  v_now timestamptz := pg_catalog.clock_timestamp();
BEGIN
  IF me IS NULL OR COALESCE(auth.jwt() ->> 'is_anonymous', 'false') = 'true'
    OR NOT COALESCE(public.has_global_role('admin'), false) THEN
    RAISE EXCEPTION 'Admin account required' USING ERRCODE = '42501';
  END IF;
  IF p_room_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.darts_duel_rooms AS room
    WHERE room.id = p_room_id AND (room.host_id = me OR room.guest_id = me)
  ) THEN
    RAISE EXCEPTION 'Room unavailable' USING ERRCODE = '42501';
  END IF;

  UPDATE public.darts_duel_rooms AS room
  SET status = 'expired', join_code_hash = NULL, updated_at = v_now, version = room.version + 1
  WHERE room.id = p_room_id
    AND (room.host_id = me OR room.guest_id = me)
    AND room.status IN ('waiting', 'active')
    AND room.expires_at <= v_now;

  RETURN public.darts_duel_room_snapshot(p_room_id);
END;
$function$;

CREATE FUNCTION public.submit_darts_duel_visit(
  p_room_id uuid,
  p_expected_version integer,
  p_darts integer[]
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  me uuid := auth.uid();
  v_now timestamptz := pg_catalog.clock_timestamp();
  v_room public.darts_duel_rooms%ROWTYPE;
  v_dart integer;
  v_points integer;
  v_before integer;
  v_after integer;
  v_bust boolean;
  v_winner uuid;
  v_earned integer;
BEGIN
  IF me IS NULL OR COALESCE(auth.jwt() ->> 'is_anonymous', 'false') = 'true'
    OR NOT COALESCE(public.has_global_role('admin'), false) THEN
    RAISE EXCEPTION 'Admin account required' USING ERRCODE = '42501';
  END IF;
  IF p_room_id IS NULL OR p_expected_version IS NULL OR p_expected_version < 0 THEN
    RAISE EXCEPTION 'Invalid visit request' USING ERRCODE = '22023';
  END IF;
  IF p_darts IS NULL OR pg_catalog.cardinality(p_darts) <> 3
    OR pg_catalog.array_lower(p_darts, 1) <> 1 OR pg_catalog.array_upper(p_darts, 1) <> 3 THEN
    RAISE EXCEPTION 'Exactly three darts are required' USING ERRCODE = '22023';
  END IF;
  FOREACH v_dart IN ARRAY p_darts LOOP
    IF v_dart IS NULL OR NOT (
      v_dart IN (0, 25, 50)
      OR v_dart BETWEEN 1 AND 20
      OR (v_dart BETWEEN 2 AND 40 AND v_dart % 2 = 0)
      OR (v_dart BETWEEN 3 AND 60 AND v_dart % 3 = 0)
    ) THEN
      RAISE EXCEPTION 'Illegal dart score' USING ERRCODE = '22023';
    END IF;
  END LOOP;

  SELECT room.* INTO v_room
  FROM public.darts_duel_rooms AS room
  WHERE room.id = p_room_id AND (room.host_id = me OR room.guest_id = me)
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Room unavailable' USING ERRCODE = '42501';
  END IF;
  IF v_room.status = 'active' AND v_room.expires_at <= v_now THEN
    UPDATE public.darts_duel_rooms AS room
    SET status = 'expired', join_code_hash = NULL, updated_at = v_now, version = room.version + 1
    WHERE room.id = v_room.id;
    RETURN public.darts_duel_room_snapshot(v_room.id);
  END IF;
  IF v_room.status <> 'active' THEN
    RAISE EXCEPTION 'Room is not active' USING ERRCODE = '22023';
  END IF;
  IF v_room.version <> p_expected_version THEN
    RETURN public.darts_duel_room_snapshot(v_room.id);
  END IF;
  IF v_room.turn_user_id <> me THEN
    RAISE EXCEPTION 'It is not your turn' USING ERRCODE = '42501';
  END IF;

  v_points := p_darts[1] + p_darts[2] + p_darts[3];
  v_before := CASE WHEN v_room.host_id = me THEN v_room.host_remaining ELSE v_room.guest_remaining END;
  v_bust := v_points > v_before;
  v_after := CASE WHEN v_bust THEN v_before ELSE v_before - v_points END;
  v_winner := CASE WHEN v_after = 0 THEN me ELSE NULL END;
  v_earned := CASE WHEN v_bust THEN 0 ELSE v_points END;

  UPDATE public.darts_duel_rooms AS room
  SET host_remaining = CASE WHEN room.host_id = me THEN v_after ELSE room.host_remaining END,
      guest_remaining = CASE WHEN room.guest_id = me THEN v_after ELSE room.guest_remaining END,
      host_visits = CASE WHEN room.host_id = me
        THEN room.host_visits || pg_catalog.jsonb_build_array(v_earned) ELSE room.host_visits END,
      guest_visits = CASE WHEN room.guest_id = me
        THEN room.guest_visits || pg_catalog.jsonb_build_array(v_earned) ELSE room.guest_visits END,
      turn_user_id = CASE WHEN room.host_id = me THEN room.guest_id ELSE room.host_id END,
      status = CASE WHEN v_winner IS NULL THEN 'active' ELSE 'finished' END,
      winner_id = v_winner,
      last_visit = pg_catalog.jsonb_build_object(
        'user_id', me,
        'darts', pg_catalog.to_jsonb(p_darts),
        'points', v_points,
        'before', v_before,
        'after', v_after,
        'bust', v_bust
      ),
      version = room.version + 1,
      updated_at = v_now
  WHERE room.id = v_room.id;

  RETURN public.darts_duel_room_snapshot(v_room.id);
END;
$function$;

CREATE FUNCTION public.leave_darts_duel_room(p_room_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  me uuid := auth.uid();
  v_now timestamptz := pg_catalog.clock_timestamp();
  v_room public.darts_duel_rooms%ROWTYPE;
BEGIN
  IF me IS NULL OR COALESCE(auth.jwt() ->> 'is_anonymous', 'false') = 'true'
    OR NOT COALESCE(public.has_global_role('admin'), false) THEN
    RAISE EXCEPTION 'Admin account required' USING ERRCODE = '42501';
  END IF;
  SELECT room.* INTO v_room
  FROM public.darts_duel_rooms AS room
  WHERE room.id = p_room_id AND (room.host_id = me OR room.guest_id = me)
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Room unavailable' USING ERRCODE = '42501';
  END IF;
  IF v_room.status IN ('waiting', 'active') THEN
    UPDATE public.darts_duel_rooms AS room
    SET status = 'cancelled', join_code_hash = NULL, updated_at = v_now, version = room.version + 1
    WHERE room.id = v_room.id;
  END IF;
  RETURN public.darts_duel_room_snapshot(v_room.id);
END;
$function$;

REVOKE ALL ON FUNCTION public.darts_duel_room_snapshot(uuid)
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.create_darts_duel_room()
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.join_darts_duel_room(text)
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.get_darts_duel_room(uuid)
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.submit_darts_duel_visit(uuid, integer, integer[])
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.leave_darts_duel_room(uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_darts_duel_room() TO authenticated;
GRANT EXECUTE ON FUNCTION public.join_darts_duel_room(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_darts_duel_room(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_darts_duel_visit(uuid, integer, integer[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.leave_darts_duel_room(uuid) TO authenticated;

DO $darts_duel_realtime$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_publication WHERE pubname = 'supabase_realtime'
  ) AND NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'darts_duel_rooms'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.darts_duel_rooms;
  END IF;
END;
$darts_duel_realtime$;

DO $darts_duel_postconditions$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_class AS relation
    WHERE relation.oid = 'public.darts_duel_rooms'::regclass AND relation.relrowsecurity
  ) OR has_table_privilege('anon', 'public.darts_duel_rooms', 'SELECT')
    OR has_table_privilege('authenticated', 'public.darts_duel_rooms', 'INSERT')
    OR has_table_privilege('authenticated', 'public.darts_duel_rooms', 'UPDATE')
    OR has_table_privilege('authenticated', 'public.darts_duel_rooms', 'DELETE')
    OR NOT has_table_privilege('authenticated', 'public.darts_duel_rooms', 'SELECT')
    OR has_table_privilege('service_role', 'public.darts_duel_rooms', 'SELECT')
    OR NOT has_function_privilege('authenticated', 'public.create_darts_duel_room()', 'EXECUTE')
    OR NOT has_function_privilege('authenticated', 'public.join_darts_duel_room(text)', 'EXECUTE')
    OR NOT has_function_privilege('authenticated', 'public.get_darts_duel_room(uuid)', 'EXECUTE')
    OR NOT has_function_privilege('authenticated', 'public.submit_darts_duel_visit(uuid,integer,integer[])', 'EXECUTE')
    OR NOT has_function_privilege('authenticated', 'public.leave_darts_duel_room(uuid)', 'EXECUTE')
    OR has_function_privilege('anon', 'public.create_darts_duel_room()', 'EXECUTE')
    OR has_function_privilege('anon', 'public.join_darts_duel_room(text)', 'EXECUTE')
    OR has_function_privilege('anon', 'public.get_darts_duel_room(uuid)', 'EXECUTE')
    OR has_function_privilege('anon', 'public.submit_darts_duel_visit(uuid,integer,integer[])', 'EXECUTE')
    OR has_function_privilege('anon', 'public.leave_darts_duel_room(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'DARTS_DUEL_POSTCONDITION_FAILED: room access must stay participant-only and RPCs must require authenticated accounts';
  END IF;
END;
$darts_duel_postconditions$;

COMMIT;
