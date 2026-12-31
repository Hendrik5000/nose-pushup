-- Alo 2027: no anonymous account may access other people's Nexus, club or competitive data.
-- Restrictive policies preserve every existing registered-user policy (including ownership).
-- Guests retain personal training, health, local games and personal profile data.
-- The auth provider itself stays off until this migration and the release are verified.
CREATE POLICY alo_registered_social_guard ON public.rooms
  AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT public.is_registered_user()))
  WITH CHECK ((SELECT public.is_registered_user()));

CREATE POLICY alo_registered_social_guard ON public.messages
  AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT public.is_registered_user()))
  WITH CHECK ((SELECT public.is_registered_user()));

CREATE POLICY alo_registered_social_guard ON public.conversations
  AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT public.is_registered_user()))
  WITH CHECK ((SELECT public.is_registered_user()));

CREATE POLICY alo_registered_social_guard ON public.conversation_members
  AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT public.is_registered_user()))
  WITH CHECK ((SELECT public.is_registered_user()));

CREATE POLICY alo_registered_social_guard ON public.message_reactions
  AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT public.is_registered_user()))
  WITH CHECK ((SELECT public.is_registered_user()));

CREATE POLICY alo_registered_social_guard ON public.message_reads
  AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT public.is_registered_user()))
  WITH CHECK ((SELECT public.is_registered_user()));

CREATE POLICY alo_registered_social_guard ON public.room_mutes
  AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT public.is_registered_user()))
  WITH CHECK ((SELECT public.is_registered_user()));

CREATE POLICY alo_registered_social_guard ON public.alo_room_tools
  AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT public.is_registered_user()))
  WITH CHECK ((SELECT public.is_registered_user()));

CREATE POLICY alo_registered_social_guard ON public.alo_room_votes
  AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT public.is_registered_user()))
  WITH CHECK ((SELECT public.is_registered_user()));

CREATE POLICY alo_registered_social_guard ON public.clubs
  AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT public.is_registered_user()))
  WITH CHECK ((SELECT public.is_registered_user()));

CREATE POLICY alo_registered_social_guard ON public.club_members
  AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT public.is_registered_user()))
  WITH CHECK ((SELECT public.is_registered_user()));

CREATE POLICY alo_registered_social_guard ON public.club_posts
  AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT public.is_registered_user()))
  WITH CHECK ((SELECT public.is_registered_user()));

CREATE POLICY alo_registered_social_guard ON public.friendships
  AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT public.is_registered_user()))
  WITH CHECK ((SELECT public.is_registered_user()));

CREATE POLICY alo_registered_social_guard ON public.friend_app_shares
  AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT public.is_registered_user()))
  WITH CHECK ((SELECT public.is_registered_user()));

-- This optional feature is installed separately on the standalone project.
DO $guard$
BEGIN
  IF to_regclass('public.friend_statuses') IS NOT NULL THEN
    CREATE POLICY alo_registered_social_guard ON public.friend_statuses
      AS RESTRICTIVE FOR ALL TO authenticated
      USING ((SELECT public.is_registered_user()))
      WITH CHECK ((SELECT public.is_registered_user()));
  END IF;
END $guard$;

-- This optional feature is installed separately on the standalone project.
DO $guard$
BEGIN
  IF to_regclass('public.friend_minigame_rounds') IS NOT NULL THEN
    CREATE POLICY alo_registered_social_guard ON public.friend_minigame_rounds
      AS RESTRICTIVE FOR ALL TO authenticated
      USING ((SELECT public.is_registered_user()))
      WITH CHECK ((SELECT public.is_registered_user()));
  END IF;
END $guard$;

CREATE POLICY alo_registered_social_guard ON public.calls
  AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT public.is_registered_user()))
  WITH CHECK ((SELECT public.is_registered_user()));

CREATE POLICY alo_registered_social_guard ON public.call_signals
  AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT public.is_registered_user()))
  WITH CHECK ((SELECT public.is_registered_user()));

CREATE POLICY alo_registered_social_guard ON public.battle_queue
  AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT public.is_registered_user()))
  WITH CHECK ((SELECT public.is_registered_user()));

CREATE POLICY alo_registered_social_guard ON public.battles
  AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT public.is_registered_user()))
  WITH CHECK ((SELECT public.is_registered_user()));

CREATE POLICY alo_registered_social_guard ON public.battle_reps
  AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT public.is_registered_user()))
  WITH CHECK ((SELECT public.is_registered_user()));

CREATE POLICY alo_registered_social_guard ON public.darts_duel_rooms
  AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT public.is_registered_user()))
  WITH CHECK ((SELECT public.is_registered_user()));

-- The private Nexus upload bucket is also protected when Storage bypasses PostgREST.
CREATE POLICY alo_registered_chat_upload_guard ON storage.objects
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (bucket_id <> 'chat-uploads' OR (SELECT public.is_registered_user()))
  WITH CHECK (bucket_id <> 'chat-uploads' OR (SELECT public.is_registered_user()));

-- These existing definer RPCs must enforce the same boundary, independently of table RLS.
-- CREATE OR REPLACE preserves the current function owner and EXECUTE grants.
CREATE OR REPLACE FUNCTION public.battle_action(p_id uuid, p_action text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  u uuid := auth.uid();
  b public.battles%ROWTYPE;
  t timestamptz;
  h integer;
  g integer;
  bot integer;
BEGIN
  IF NOT public.is_registered_user() THEN RAISE EXCEPTION 'registered_account_required' USING ERRCODE = '42501'; END IF;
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
END $function$;

CREATE OR REPLACE FUNCTION public.can_read_chat_upload(p_name text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  folder_scope text := (storage.foldername(p_name))[2];
  target uuid;
BEGIN
  IF NOT public.is_registered_user() OR folder_scope IS NULL THEN
    RETURN false;
  END IF;
  IF folder_scope !~ '^(conv|room)-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN false;
  END IF;
  target := pg_catalog.substr(folder_scope, pg_catalog.strpos(folder_scope, '-') + 1)::uuid;
  IF pg_catalog.left(folder_scope, 5) = 'conv-' THEN
    RETURN EXISTS (
      SELECT 1 FROM public.conversation_members m
      WHERE m.conversation_id = target AND m.user_id = auth.uid()
    );
  END IF;
  RETURN EXISTS (SELECT 1 FROM public.rooms r WHERE r.id = target);
END;
$function$;

CREATE OR REPLACE FUNCTION public.club_league()
 RETURNS TABLE(club_id uuid, name text, color text, members integer, week_reps integer, weekly_goal integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT c.id, c.name, c.color, COUNT(DISTINCT m.user_id)::int, COALESCE(SUM(d.total_reps), 0)::int, c.weekly_goal
  FROM public.clubs c
  LEFT JOIN public.club_members m ON m.club_id = c.id
  LEFT JOIN public.daily_stats d ON d.user_id = m.user_id AND d.day >= date_trunc('week', CURRENT_DATE)::date
  WHERE public.is_registered_user() AND (NOT c.is_private OR public.is_club_member(c.id, auth.uid()))
  GROUP BY c.id ORDER BY 5 DESC LIMIT 50;
$function$;

CREATE OR REPLACE FUNCTION public.get_chat_display_names(p_user_ids uuid[])
 RETURNS TABLE(user_id uuid, display_name text, avatar_url text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
  SELECT p.id, COALESCE(NULLIF(pg_catalog.btrim(p.display_name), ''), 'Mitglied'), p.avatar_url
  FROM public.profiles p
  WHERE p.id = ANY (p_user_ids[1:100])
    AND public.is_registered_user()
    AND (
      p.id = auth.uid()
      OR public.are_friends(auth.uid(), p.id)
      OR EXISTS (
        SELECT 1
        FROM public.conversation_members a
        JOIN public.conversation_members b ON b.conversation_id = a.conversation_id
        WHERE a.user_id = auth.uid() AND b.user_id = p.id
      )
      OR EXISTS (SELECT 1 FROM public.messages m WHERE m.user_id = p.id AND m.room_id IS NOT NULL)
    )
$function$;

CREATE OR REPLACE FUNCTION public.join_club_by_code(_code text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _club public.clubs%ROWTYPE; _count integer;
BEGIN
  IF NOT public.is_registered_user() THEN RAISE EXCEPTION 'registered_account_required' USING ERRCODE = '42501'; END IF;
  SELECT * INTO _club FROM public.clubs WHERE code = upper(trim(_code)) AND NOT is_private;
  IF NOT FOUND OR public.alo_blocked(auth.uid(), _club.owner_id) THEN RAISE EXCEPTION 'Club nicht gefunden'; END IF;
  SELECT COUNT(*) INTO _count FROM public.club_members WHERE club_id = _club.id;
  IF _count >= 30 THEN RAISE EXCEPTION 'Club ist voll'; END IF;
  INSERT INTO public.club_members (club_id, user_id, role) VALUES (_club.id, auth.uid(), 'member')
  ON CONFLICT (club_id, user_id) DO NOTHING;
  RETURN _club.id;
END $function$;

-- A public, side-effect-free release marker. The frontend additionally checks the auth setting.
CREATE FUNCTION public.alo_guest_access_ready()
RETURNS boolean LANGUAGE sql STABLE SET search_path = ''
AS $guest_ready$
  SELECT count(*) = 23 FROM pg_catalog.pg_policies
  WHERE permissive = 'RESTRICTIVE'
    AND ((schemaname = 'public' AND policyname = 'alo_registered_social_guard')
      OR (schemaname = 'storage' AND tablename = 'objects'
        AND policyname = 'alo_registered_chat_upload_guard'))
$guest_ready$;
REVOKE ALL ON FUNCTION public.alo_guest_access_ready() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.alo_guest_access_ready() TO anon, authenticated;

