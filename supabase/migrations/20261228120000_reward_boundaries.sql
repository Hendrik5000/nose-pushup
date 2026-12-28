BEGIN;
-- Client bootstrap and acknowledgement are the only required writes here.
REVOKE INSERT ON public.profiles FROM PUBLIC, anon, authenticated;
GRANT INSERT (id, display_name) ON public.profiles TO authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.user_achievements FROM PUBLIC, anon, authenticated;
GRANT UPDATE (seen) ON public.user_achievements TO authenticated;

-- Only retire a legacy trigger when its enabled replacement calls the same function.
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT old.tgname, old.tgrelid::regclass AS relation
    FROM pg_trigger old JOIN pg_trigger replacement
      ON replacement.tgrelid=old.tgrelid AND replacement.tgfoid=old.tgfoid
      AND replacement.tgname || '_trg'=old.tgname AND replacement.tgenabled IN ('O','A')
    WHERE old.tgrelid IN ('public.battles'::regclass,'public.workouts'::regclass)
      AND old.tgname IN ('on_battle_finished_trg','on_workout_inserted_trg','on_workout_progress_challenges_trg')
  LOOP
    EXECUTE format('DROP TRIGGER %I ON %s',r.tgname,r.relation);
  END LOOP;
END $$;

REVOKE INSERT, UPDATE, DELETE ON public.user_challenges FROM PUBLIC, anon, authenticated;
DROP POLICY IF EXISTS "Friends can view profile" ON public.profiles;
DROP POLICY IF EXISTS "Battle opponents can view profile" ON public.profiles;
CREATE POLICY profile_private_fields ON public.profiles AS RESTRICTIVE FOR SELECT TO authenticated
  USING (id=auth.uid());

CREATE FUNCTION public.competition_names(p_ids uuid[])
RETURNS TABLE(id uuid, display_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT p.id,p.display_name FROM public.profiles p
  WHERE p.id=ANY(p_ids[1:200]) AND (p.id=auth.uid() OR (
    (auth.jwt()->>'is_anonymous')::boolean IS NOT TRUE AND (
      EXISTS (SELECT FROM public.friendships f WHERE f.status='accepted' AND
        ((f.requester_id=auth.uid() AND f.addressee_id=p.id) OR
         (f.addressee_id=auth.uid() AND f.requester_id=p.id)))
      OR EXISTS (SELECT FROM public.battles b WHERE
        ((b.host_id=auth.uid() AND b.guest_id=p.id) OR (b.guest_id=auth.uid() AND b.host_id=p.id)))
    )))
$$;
REVOKE ALL ON FUNCTION public.competition_names(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.competition_names(uuid[]) TO authenticated;

ALTER TABLE public.battles ADD COLUMN matchmaking boolean NOT NULL DEFAULT false;
REVOKE INSERT, UPDATE, DELETE, UPDATE(guest_id) ON public.battles FROM PUBLIC, anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.battle_reps FROM PUBLIC, anon, authenticated;
GRANT INSERT(code,host_id,duration_s,is_bot,mode,target_reps,rematch_of,status)
  ON public.battles TO authenticated;
CREATE POLICY battle_safe_creation ON public.battles AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (host_id = auth.uid() AND status = 'waiting' AND duration_s BETWEEN 15 AND 600
    AND target_reps BETWEEN 0 AND 500 AND mode IN ('first_to','timed','sprint','endurance'));

-- Serialize taps and settlement on the same row. Only the server clock is authoritative.
CREATE FUNCTION public.battle_action(p_id uuid, p_action text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  u uuid := auth.uid();
  b public.battles%ROWTYPE;
  t timestamptz;
  h integer;
  g integer;
  bot integer;
BEGIN
  SELECT * INTO b FROM public.battles WHERE id=p_id AND (host_id=u OR guest_id=u) FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Battle unavailable' USING ERRCODE='42501'; END IF;
  t := clock_timestamp();
  IF p_action='start' THEN
    IF u<>b.host_id OR b.status<>'waiting' OR (NOT b.is_bot AND b.guest_id IS NULL)
      OR b.guest_id=b.host_id THEN RAISE EXCEPTION 'Cannot start'; END IF;
    UPDATE public.battles SET status='active', started_at=t,
      ends_at=t+make_interval(secs=>b.duration_s) WHERE id=p_id;
    RETURN '{}'::jsonb;
  END IF;
  IF p_action='finish' AND b.status='finished' THEN
    RETURN jsonb_build_object('winner_id',b.winner_id,'host_count',b.host_count,'guest_count',b.guest_count);
  END IF;
  IF b.status<>'active' OR b.started_at IS NULL OR (NOT b.is_bot AND b.guest_id IS NULL)
    THEN RAISE EXCEPTION 'Inactive battle'; END IF;
  b.ends_at := coalesce(b.ends_at,b.started_at+make_interval(secs=>b.duration_s));
  IF p_action='tap' THEN
    IF t < b.started_at OR t >= b.ends_at OR EXISTS (
      SELECT FROM public.battle_reps WHERE battle_id=p_id AND user_id=u
        AND created_at > t-interval '250 milliseconds'
    ) THEN RAISE EXCEPTION 'Invalid tap'; END IF;
    INSERT INTO public.battle_reps(battle_id,user_id,count,created_at) VALUES(p_id,u,1,t);
  ELSIF p_action IS DISTINCT FROM 'finish' THEN RAISE EXCEPTION 'Unknown action';
  END IF;
  SELECT count(*) FILTER (WHERE user_id=b.host_id), count(*) FILTER (WHERE user_id=b.guest_id)
    INTO h,g FROM public.battle_reps WHERE battle_id=p_id
      AND created_at>=b.started_at AND created_at<b.ends_at;
  IF b.is_bot THEN
    bot := greatest(0,floor((extract(epoch FROM least(t,b.ends_at)-b.started_at)-3.2)/1.65));
    g := bot;
  END IF;
  IF b.mode='first_to' AND b.target_reps>0 AND greatest(h,g)>=b.target_reps THEN
    IF b.is_bot AND g>=b.target_reps THEN
      g := b.target_reps;
      h := least(h,g-1);
    END IF;
  ELSIF t<b.ends_at THEN
    IF p_action='tap' THEN RETURN jsonb_build_object('host_count',h,'guest_count',g); END IF;
    RAISE EXCEPTION 'Battle still running';
  END IF;
  UPDATE public.battles SET status='finished',host_count=h,guest_count=g,
    winner_id=CASE WHEN h>g THEN b.host_id WHEN g>h THEN b.guest_id END
    WHERE id=p_id RETURNING * INTO b;
  RETURN jsonb_build_object('winner_id',b.winner_id,'host_count',h,'guest_count',g);
END $$;
REVOKE ALL ON FUNCTION public.battle_action(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.battle_action(uuid,text) TO authenticated;
COMMIT;
