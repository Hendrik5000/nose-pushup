-- INAKTIVER ENTWURF (ALO 2027). Supabase führt diesen Ordner nicht aus.
-- Erst nach Freigabe durch Hendrik als eigene Migration mit neuem Zeitstempel übernehmen.
-- Verändert keine gespeicherten XP, Rekorde, Trainings oder Nachrichten.
-- Alle neuen Tabellen sind für Browser gesperrt; Zugriff nur über die Funktionen unten.
BEGIN;

DO $preflight$
DECLARE missing text;
BEGIN
  SELECT string_agg(name, ', ') INTO missing FROM unnest(ARRAY[
    'public.profiles','public.workouts','public.friendships','public.conversations',
    'public.conversation_members','public.messages','public.message_reactions','public.clubs',
    'public.club_members','public.club_posts','public.marketplace_apps','public.user_challenges','public.health_entries',
    'storage.buckets','auth.sessions'
  ]) AS name WHERE to_regclass(name) IS NULL;
  IF missing IS NOT NULL THEN RAISE EXCEPTION 'ALO_2027_SCHEMA_MISMATCH: %', missing; END IF;
END $preflight$;

-- Sagt der App, dass die folgenden Funktionen vorhanden sind. Vorher blendet sie alles aus.
CREATE FUNCTION public.alo_2027_features() RETURNS integer
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$ SELECT 1 $$;

CREATE FUNCTION public.alo_member() RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_registered_user() THEN
    RAISE EXCEPTION 'registered_account_required' USING ERRCODE = '42501';
  END IF;
  RETURN auth.uid();
END $$;

CREATE FUNCTION public.alo_name(p_user uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT COALESCE((SELECT NULLIF(btrim(display_name), '') FROM public.profiles WHERE id = p_user), 'Mitglied')
$$;

-- ALO-118 Blockieren ------------------------------------------------------------------------
CREATE TABLE public.user_blocks (
  blocker_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);
CREATE INDEX user_blocks_blocked_idx ON public.user_blocks (blocked_id);

CREATE FUNCTION public.alo_blocked(a uuid, b uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_blocks
    WHERE (blocker_id = a AND blocked_id = b) OR (blocker_id = b AND blocked_id = a))
$$;

-- Jede neue Freundschaft läuft über diese Tabelle: Code, Einladung und künftige Wege.
CREATE FUNCTION public.friendships_block_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  IF NEW.status IN ('pending', 'accepted') AND public.alo_blocked(NEW.requester_id, NEW.addressee_id) THEN
    RAISE EXCEPTION 'contact_unavailable' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER friendships_block_guard_trg BEFORE INSERT OR UPDATE ON public.friendships
  FOR EACH ROW EXECUTE FUNCTION public.friendships_block_guard();

-- ALO-085 Zurückziehen, ALO-089 Dateien -------------------------------------------------------
ALTER TABLE public.messages ADD COLUMN withdrawn_at timestamptz;

CREATE OR REPLACE FUNCTION public.messages_attachment_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE
  expected_prefix text;
  ext text;
BEGIN
  IF NEW.withdrawn_at IS NOT NULL AND current_user IN ('authenticated', 'anon') THEN
    RAISE EXCEPTION 'message_withdrawn' USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF OLD.withdrawn_at IS NOT NULL AND NEW.withdrawn_at IS NULL THEN
      RAISE EXCEPTION 'message_withdrawn' USING ERRCODE = '42501';
    END IF;
    IF NEW.user_id IS DISTINCT FROM OLD.user_id
      OR NEW.room_id IS DISTINCT FROM OLD.room_id
      OR NEW.conversation_id IS DISTINCT FROM OLD.conversation_id
      OR (NEW.withdrawn_at IS NULL AND (
        NEW.attachment_url IS DISTINCT FROM OLD.attachment_url
        OR NEW.attachment_type IS DISTINCT FROM OLD.attachment_type
        OR NEW.attachment_name IS DISTINCT FROM OLD.attachment_name
        OR NEW.attachment_size IS DISTINCT FROM OLD.attachment_size)) THEN
      RAISE EXCEPTION 'message_target_and_attachment_immutable' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.attachment_url IS NULL THEN
    IF NEW.attachment_type IS NOT NULL OR NEW.attachment_name IS NOT NULL OR NEW.attachment_size IS NOT NULL THEN
      RAISE EXCEPTION 'attachment_metadata_without_file' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;

  ext := CASE NEW.attachment_type
    WHEN 'image/jpeg' THEN 'jpg' WHEN 'image/png' THEN 'png' WHEN 'image/webp' THEN 'webp'
    WHEN 'image/gif' THEN 'gif' WHEN 'application/pdf' THEN 'pdf' WHEN 'text/plain' THEN 'txt' END;
  IF ext IS NULL THEN RAISE EXCEPTION 'attachment_type_invalid' USING ERRCODE = '23514'; END IF;
  expected_prefix := NEW.user_id::text || '/' ||
    CASE WHEN NEW.room_id IS NOT NULL THEN 'room-' || NEW.room_id::text
         ELSE 'conv-' || NEW.conversation_id::text END || '/';
  IF left(NEW.attachment_url, length(expected_prefix)) <> expected_prefix
    OR substr(NEW.attachment_url, length(expected_prefix) + 1)
         !~ ('^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.' || ext || '$') THEN
    RAISE EXCEPTION 'attachment_path_invalid' USING ERRCODE = '23514';
  END IF;
  IF NEW.attachment_size IS NULL OR NEW.attachment_size <= 0 OR NEW.attachment_size > 5242880 THEN
    RAISE EXCEPTION 'attachment_size_invalid' USING ERRCODE = '23514';
  END IF;
  IF NEW.attachment_name IS NOT NULL AND char_length(NEW.attachment_name) > 200 THEN
    RAISE EXCEPTION 'attachment_name_invalid' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;

-- Der Speicher selbst weist andere Typen und mehr als 5 MB ab.
UPDATE storage.buckets SET public = false, file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/jpeg','image/png','image/webp','image/gif','application/pdf','text/plain']
  WHERE id = 'chat-uploads';

CREATE OR REPLACE FUNCTION public.can_write_chat_upload(p_name text) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  folders text[] := storage.foldername(p_name);
  target uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_registered_user() THEN RETURN false; END IF;
  IF COALESCE(array_length(folders, 1), 0) <> 2 OR folders[1] <> auth.uid()::text
    OR p_name !~ '\.(jpg|png|webp|gif|pdf|txt)$'
    OR folders[2] !~ '^(conv|room)-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN false;
  END IF;
  target := substr(folders[2], strpos(folders[2], '-') + 1)::uuid;
  IF left(folders[2], 5) = 'conv-' THEN RETURN public.can_post_in_conversation(target); END IF;
  RETURN EXISTS (SELECT 1 FROM public.rooms r WHERE r.id = target);
END $$;

-- ALO-096 Gruppen und Rollen ------------------------------------------------------------------
ALTER TABLE public.conversation_members ADD COLUMN role text NOT NULL DEFAULT 'member'
  CHECK (role IN ('owner', 'moderator', 'member'));
UPDATE public.conversation_members m SET role = 'owner'
  FROM public.conversations c
  WHERE c.id = m.conversation_id AND c.kind = 'group' AND c.created_by = m.user_id;

CREATE FUNCTION public.group_role(p_group uuid, p_user uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT m.role FROM public.conversation_members m JOIN public.conversations c ON c.id = m.conversation_id
  WHERE c.kind = 'group' AND c.id = p_group AND m.user_id = p_user
$$;

CREATE FUNCTION public.group_create(p_name text, p_members uuid[]) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE conv uuid;
BEGIN
  IF char_length(btrim(COALESCE(p_name, ''))) NOT BETWEEN 1 AND 60 THEN RAISE EXCEPTION 'invalid_name'; END IF;
  conv := public.create_group(p_name, p_members); -- prüft Konto, Freundschaft und Anzahl
  UPDATE public.conversation_members SET role = 'owner'
    WHERE conversation_id = conv AND user_id = auth.uid();
  RETURN conv;
END $$;

CREATE FUNCTION public.my_groups() RETURNS TABLE (
  conversation_id uuid, name text, role text, members integer, last_message_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT c.id, COALESCE(c.name, 'Gruppe'), m.role,
    (SELECT count(*)::int FROM public.conversation_members x WHERE x.conversation_id = c.id), c.last_message_at
  FROM public.conversations c JOIN public.conversation_members m ON m.conversation_id = c.id
  WHERE c.kind = 'group' AND m.user_id = auth.uid() ORDER BY c.last_message_at DESC
$$;

CREATE FUNCTION public.group_members(p_group uuid) RETURNS TABLE (user_id uuid, name text, role text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT m.user_id, public.alo_name(m.user_id), m.role FROM public.conversation_members m
  WHERE m.conversation_id = p_group AND public.group_role(p_group, auth.uid()) IS NOT NULL
  ORDER BY array_position(ARRAY['owner','moderator','member'], m.role), m.joined_at
$$;

-- p_action: add | remove | moderator | member | owner | leave
CREATE FUNCTION public.group_change(p_group uuid, p_user uuid, p_action text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE me uuid := public.alo_member(); mine text; theirs text; heir uuid;
BEGIN
  PERFORM 1 FROM public.conversations WHERE id = p_group AND kind = 'group' FOR UPDATE;
  mine := public.group_role(p_group, me);
  IF mine IS NULL THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  theirs := public.group_role(p_group, p_user);
  IF p_action = 'leave' THEN
    DELETE FROM public.conversation_members WHERE conversation_id = p_group AND user_id = me;
    IF mine = 'owner' THEN
      SELECT user_id INTO heir FROM public.conversation_members WHERE conversation_id = p_group
        ORDER BY (role = 'moderator') DESC, joined_at, user_id LIMIT 1;
      IF heir IS NULL THEN DELETE FROM public.conversations WHERE id = p_group;
      ELSE UPDATE public.conversation_members SET role = 'owner'
        WHERE conversation_id = p_group AND user_id = heir; END IF;
    END IF;
  ELSIF p_action = 'add' THEN
    IF mine = 'member' THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
    IF NOT public.are_friends(me, p_user) THEN RAISE EXCEPTION 'not_friends' USING ERRCODE = '42501'; END IF;
    IF (SELECT count(*) FROM public.conversation_members WHERE conversation_id = p_group) >= 31 THEN
      RAISE EXCEPTION 'too_many_members'; END IF;
    INSERT INTO public.conversation_members (conversation_id, user_id) VALUES (p_group, p_user)
      ON CONFLICT DO NOTHING;
  ELSIF p_action = 'remove' THEN
    IF theirs IS NULL OR p_user = me
      OR NOT (mine = 'owner' OR (mine = 'moderator' AND theirs = 'member')) THEN
      RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
    DELETE FROM public.conversation_members WHERE conversation_id = p_group AND user_id = p_user;
  ELSIF p_action IN ('moderator', 'member', 'owner') THEN
    IF mine <> 'owner' OR theirs IS NULL OR p_user = me THEN
      RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
    UPDATE public.conversation_members SET role = p_action WHERE conversation_id = p_group AND user_id = p_user;
    IF p_action = 'owner' THEN
      UPDATE public.conversation_members SET role = 'moderator' WHERE conversation_id = p_group AND user_id = me;
    END IF;
  ELSE RAISE EXCEPTION 'invalid_action';
  END IF;
END $$;

-- Eigene Nachricht jederzeit; in Gruppen zusätzlich durch Besitzer und Moderatoren.
-- Text, Anhang und Reaktionen sind sofort weg, der Hinweis nach 30 Tagen.
CREATE FUNCTION public.withdraw_message(p_message uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE me uuid := public.alo_member(); m public.messages%ROWTYPE; mine text; theirs text;
BEGIN
  DELETE FROM public.messages WHERE user_id = me AND withdrawn_at < now() - interval '30 days';
  SELECT * INTO m FROM public.messages WHERE id = p_message FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  IF m.user_id <> me THEN
    mine := public.group_role(m.conversation_id, me);
    theirs := public.group_role(m.conversation_id, m.user_id);
    IF COALESCE(mine, 'member') = 'member' OR (mine = 'moderator' AND theirs = 'owner') THEN
      RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  END IF;
  IF m.withdrawn_at IS NOT NULL THEN RETURN true; END IF;
  UPDATE public.messages SET content = '', attachment_url = NULL, attachment_type = NULL,
    attachment_name = NULL, attachment_size = NULL, link_preview = NULL, edited_at = NULL, pinned_at = NULL,
    withdrawn_at = now() WHERE id = p_message;
  DELETE FROM public.message_reactions WHERE message_id = p_message;
  RETURN true;
END $$;

-- ALO-093 Tippen, ALO-094 Gelesen, ALO-095 Online ----------------------------------------------
-- Alles ist anfangs aus. Ohne eigene Freigabe wird nichts gespeichert und nichts angezeigt.
CREATE TABLE public.social_settings (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  online boolean NOT NULL DEFAULT false,
  receipts boolean NOT NULL DEFAULT false,
  typing boolean NOT NULL DEFAULT false
);
CREATE TABLE public.chat_presence (
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  read_at timestamptz,
  typing_until timestamptz,
  online_until timestamptz,
  PRIMARY KEY (conversation_id, user_id)
);

CREATE FUNCTION public.set_social_settings(p_online boolean, p_receipts boolean, p_typing boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE me uuid := public.alo_member();
BEGIN
  INSERT INTO public.social_settings VALUES (me, p_online, p_receipts, p_typing)
    ON CONFLICT (user_id) DO UPDATE SET online = EXCLUDED.online, receipts = EXCLUDED.receipts,
      typing = EXCLUDED.typing;
  UPDATE public.chat_presence SET
    read_at = CASE WHEN p_receipts THEN read_at END,
    typing_until = CASE WHEN p_typing THEN typing_until END,
    online_until = CASE WHEN p_online THEN online_until END
    WHERE user_id = me;
END $$;

-- Ein Aufruf meldet den eigenen Stand und liest den der anderen. Fristen setzt nur der Server;
-- bricht ein Gerät ab, verschwinden Tippen nach 8 und Online nach 45 Sekunden von selbst.
CREATE FUNCTION public.chat_presence_sync(p_conversation uuid, p_typing boolean, p_read_until timestamptz)
RETURNS TABLE (user_id uuid, name text, typing boolean, online boolean, read_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE me uuid := public.alo_member(); s public.social_settings%ROWTYPE;
BEGIN
  IF NOT public.is_conversation_member(p_conversation, me) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  SELECT * INTO s FROM public.social_settings x WHERE x.user_id = me;
  IF s.online OR s.receipts OR s.typing THEN
    INSERT INTO public.chat_presence AS p VALUES (p_conversation, me,
      CASE WHEN s.receipts THEN LEAST(p_read_until, now()) END,
      CASE WHEN s.typing AND p_typing THEN now() + interval '8 seconds' END,
      CASE WHEN s.online THEN now() + interval '45 seconds' END)
    ON CONFLICT ON CONSTRAINT chat_presence_pkey DO UPDATE SET
      read_at = CASE WHEN s.receipts THEN GREATEST(p.read_at, EXCLUDED.read_at) END,
      typing_until = EXCLUDED.typing_until, online_until = EXCLUDED.online_until;
  END IF;
  -- Gegenseitig: Wer etwas nicht teilt, sieht es auch bei anderen nicht.
  RETURN QUERY SELECT p.user_id, public.alo_name(p.user_id),
      COALESCE(s.typing AND o.typing AND p.typing_until > now(), false),
      COALESCE(s.online AND o.online AND p.online_until > now(), false),
      CASE WHEN s.receipts AND o.receipts THEN p.read_at END
    FROM public.chat_presence p
    JOIN public.social_settings o ON o.user_id = p.user_id
    JOIN public.conversation_members m ON m.conversation_id = p.conversation_id AND m.user_id = p.user_id
    WHERE p.conversation_id = p_conversation AND p.user_id <> me AND NOT public.alo_blocked(me, p.user_id);
END $$;

-- ALO-113 Private Clubs -----------------------------------------------------------------------
ALTER TABLE public.clubs ADD COLUMN is_private boolean NOT NULL DEFAULT false;
CREATE TABLE public.club_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
  inviter_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  invitee_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '14 days',
  UNIQUE (club_id, invitee_id)
);

CREATE FUNCTION public.set_club_private(p_club uuid, p_private boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  UPDATE public.clubs SET is_private = p_private WHERE id = p_club AND owner_id = public.alo_member();
  IF NOT FOUND THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
END $$;

CREATE FUNCTION public.invite_to_club(p_club uuid, p_friend uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE me uuid := public.alo_member();
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.clubs WHERE id = p_club AND owner_id = me)
    OR NOT public.are_friends(me, p_friend) THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  IF EXISTS (SELECT 1 FROM public.club_members WHERE club_id = p_club AND user_id = p_friend) THEN RETURN; END IF;
  INSERT INTO public.club_invitations (club_id, inviter_id, invitee_id) VALUES (p_club, me, p_friend)
    ON CONFLICT (club_id, invitee_id) DO UPDATE SET inviter_id = me, expires_at = now() + interval '14 days';
END $$;

CREATE FUNCTION public.answer_club_invitation(p_invitation uuid, p_accept boolean) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE me uuid := public.alo_member(); i public.club_invitations%ROWTYPE;
BEGIN
  DELETE FROM public.club_invitations WHERE id = p_invitation AND (invitee_id = me OR (inviter_id = me AND NOT p_accept))
    RETURNING * INTO i;
  IF NOT FOUND THEN RETURN false; END IF;
  IF NOT p_accept THEN RETURN true; END IF;
  IF i.expires_at < now() OR public.alo_blocked(me, i.inviter_id) THEN RETURN false; END IF;
  PERFORM 1 FROM public.clubs WHERE id = i.club_id AND owner_id = i.inviter_id FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  IF EXISTS (SELECT 1 FROM public.club_members WHERE user_id = me) THEN RAISE EXCEPTION 'already_in_club'; END IF;
  IF (SELECT count(*) FROM public.club_members WHERE club_id = i.club_id) >= 30 THEN RAISE EXCEPTION 'club_full'; END IF;
  INSERT INTO public.club_members (club_id, user_id, role) VALUES (i.club_id, me, 'member');
  RETURN true;
END $$;

-- Wie bisher, aber ein privater Club ist per Code nicht auffindbar.
CREATE OR REPLACE FUNCTION public.join_club_by_code(_code text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _club public.clubs%ROWTYPE; _count integer;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Nicht angemeldet'; END IF;
  SELECT * INTO _club FROM public.clubs WHERE code = upper(trim(_code)) AND NOT is_private;
  IF NOT FOUND OR public.alo_blocked(auth.uid(), _club.owner_id) THEN RAISE EXCEPTION 'Club nicht gefunden'; END IF;
  SELECT COUNT(*) INTO _count FROM public.club_members WHERE club_id = _club.id;
  IF _count >= 30 THEN RAISE EXCEPTION 'Club ist voll'; END IF;
  INSERT INTO public.club_members (club_id, user_id, role) VALUES (_club.id, auth.uid(), 'member')
  ON CONFLICT (club_id, user_id) DO NOTHING;
  RETURN _club.id;
END $$;

CREATE OR REPLACE FUNCTION public.club_league()
RETURNS TABLE(club_id uuid, name text, color text, members integer, week_reps integer, weekly_goal integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT c.id, c.name, c.color, COUNT(DISTINCT m.user_id)::int, COALESCE(SUM(d.total_reps), 0)::int, c.weekly_goal
  FROM public.clubs c
  LEFT JOIN public.club_members m ON m.club_id = c.id
  LEFT JOIN public.daily_stats d ON d.user_id = m.user_id AND d.day >= date_trunc('week', CURRENT_DATE)::date
  WHERE NOT c.is_private OR public.is_club_member(c.id, auth.uid())
  GROUP BY c.id ORDER BY 5 DESC LIMIT 50;
$$;

-- ALO-109 Aktivitätsfeed, ALO-110 Sichtbarkeit ---------------------------------------------------
-- Ein Training ist unsichtbar, bis es ausdrücklich geteilt wird. Werte kommen aus dem Training selbst.
CREATE TABLE public.activity_shares (
  workout_id uuid PRIMARY KEY REFERENCES public.workouts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  audience text NOT NULL CHECK (audience IN ('friends', 'club')),
  shared_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX activity_shares_user_idx ON public.activity_shares (user_id, shared_at DESC);

CREATE FUNCTION public.share_activity(p_workout uuid, p_audience text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE me uuid := public.alo_member();
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.workouts WHERE id = p_workout AND user_id = me) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  IF p_audience = 'private' THEN DELETE FROM public.activity_shares WHERE workout_id = p_workout; RETURN; END IF;
  INSERT INTO public.activity_shares (workout_id, user_id, audience) VALUES (p_workout, me, p_audience)
    ON CONFLICT (workout_id) DO UPDATE SET audience = EXCLUDED.audience;
END $$;

CREATE FUNCTION public.activity_feed(p_before timestamptz DEFAULT NULL)
RETURNS TABLE (workout_id uuid, name text, own boolean, audience text, exercise_id text, count integer,
  duration_ms bigint, done_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT w.id, public.alo_name(a.user_id), a.user_id = auth.uid(), a.audience, w.exercise_id::text,
    w.count, w.duration_ms::bigint, w.created_at
  FROM public.activity_shares a JOIN public.workouts w ON w.id = a.workout_id
  WHERE w.created_at < COALESCE(p_before, 'infinity') AND (a.user_id = auth.uid()
    OR (NOT public.alo_blocked(auth.uid(), a.user_id) AND (
      (a.audience = 'friends' AND public.are_friends(auth.uid(), a.user_id))
      OR (a.audience = 'club' AND EXISTS (SELECT 1 FROM public.club_members x JOIN public.club_members y
        ON y.club_id = x.club_id WHERE x.user_id = auth.uid() AND y.user_id = a.user_id)))))
  ORDER BY w.created_at DESC, w.id LIMIT 30
$$;

-- ALO-119 Melden ------------------------------------------------------------------------------
CREATE TABLE public.content_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  kind text NOT NULL CHECK (kind IN ('message', 'club_post', 'app')),
  target_id uuid NOT NULL,
  reason text NOT NULL CHECK (reason IN ('beleidigung', 'belaestigung', 'gefahr', 'spam', 'anderes')),
  note text NOT NULL DEFAULT '' CHECK (char_length(note) <= 500),
  excerpt text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'done', 'dismissed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz,
  UNIQUE (reporter_id, kind, target_id)
);

CREATE FUNCTION public.report_content(p_kind text, p_target uuid, p_reason text, p_note text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE me uuid := public.alo_member(); seen text;
BEGIN
  -- Nur was man selbst sehen darf; sonst verriete eine Meldung fremde Inhalte.
  IF p_kind = 'message' THEN
    SELECT COALESCE(NULLIF(content, ''), attachment_name, '') INTO seen FROM public.messages
      WHERE id = p_target AND user_id <> me AND withdrawn_at IS NULL
        AND (room_id IS NOT NULL OR public.is_conversation_member(conversation_id, me));
  ELSIF p_kind = 'club_post' THEN
    SELECT body INTO seen FROM public.club_posts
      WHERE id = p_target AND user_id <> me AND public.is_club_member(club_id, me);
  ELSIF p_kind = 'app' THEN
    SELECT '' INTO seen FROM public.marketplace_apps WHERE id = p_target AND status = 'published';
  END IF;
  IF seen IS NULL THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  IF (SELECT count(*) FROM public.content_reports
      WHERE reporter_id = me AND created_at > now() - interval '1 day') >= 20 THEN
    RAISE EXCEPTION 'too_many_reports'; END IF;
  INSERT INTO public.content_reports (reporter_id, kind, target_id, reason, note, excerpt)
    VALUES (me, p_kind, p_target, p_reason, btrim(COALESCE(p_note, '')), left(seen, 500))
    ON CONFLICT (reporter_id, kind, target_id) DO NOTHING;
END $$;

CREATE FUNCTION public.list_content_reports() RETURNS TABLE (id uuid, kind text, reason text, note text,
  excerpt text, status text, created_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  IF NOT public.has_global_role('admin') THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  -- Aufbewahrung: 90 Tage nach Abschluss.
  DELETE FROM public.content_reports r WHERE r.closed_at < now() - interval '90 days';
  RETURN QUERY SELECT r.id, r.kind, r.reason, r.note, r.excerpt, r.status, r.created_at
    FROM public.content_reports r ORDER BY (r.status = 'open') DESC, r.created_at DESC LIMIT 100;
END $$;

CREATE FUNCTION public.close_content_report(p_report uuid, p_status text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  IF NOT public.has_global_role('admin') OR p_status NOT IN ('done', 'dismissed') THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  UPDATE public.content_reports SET status = p_status, closed_at = now() WHERE id = p_report;
END $$;

-- ALO-147 Gemeinsame Challenges -----------------------------------------------------------------
CREATE TABLE public.coop_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 60),
  exercise_id text NOT NULL CHECK (char_length(exercise_id) BETWEEN 1 AND 60),
  goal integer NOT NULL CHECK (goal BETWEEN 1 AND 100000),
  starts_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz NOT NULL
);
CREATE TABLE public.coop_members (
  challenge_id uuid NOT NULL REFERENCES public.coop_challenges(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  joined_at timestamptz,
  PRIMARY KEY (challenge_id, user_id)
);

CREATE FUNCTION public.coop_create(p_title text, p_exercise text, p_goal integer, p_days integer, p_friends uuid[])
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE me uuid := public.alo_member(); new_id uuid; friend uuid;
BEGIN
  IF p_days NOT BETWEEN 1 AND 60 OR COALESCE(array_length(p_friends, 1), 0) NOT BETWEEN 1 AND 9 THEN
    RAISE EXCEPTION 'invalid_challenge'; END IF;
  IF (SELECT count(*) FROM public.coop_challenges WHERE owner_id = me AND ends_at > now()) >= 10 THEN
    RAISE EXCEPTION 'too_many_challenges'; END IF;
  INSERT INTO public.coop_challenges (owner_id, title, exercise_id, goal, ends_at)
    VALUES (me, btrim(p_title), p_exercise, p_goal, now() + make_interval(days => p_days)) RETURNING id INTO new_id;
  INSERT INTO public.coop_members VALUES (new_id, me, now());
  FOREACH friend IN ARRAY p_friends LOOP
    IF NOT public.are_friends(me, friend) THEN RAISE EXCEPTION 'not_friends' USING ERRCODE = '42501'; END IF;
    INSERT INTO public.coop_members VALUES (new_id, friend, NULL) ON CONFLICT DO NOTHING;
  END LOOP;
  RETURN new_id;
END $$;

CREATE FUNCTION public.coop_answer(p_challenge uuid, p_join boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE me uuid := public.alo_member();
BEGIN
  IF p_join THEN
    UPDATE public.coop_members m SET joined_at = COALESCE(joined_at, now()) FROM public.coop_challenges c
      WHERE m.challenge_id = p_challenge AND m.user_id = me AND c.id = m.challenge_id AND c.ends_at > now();
  ELSIF EXISTS (SELECT 1 FROM public.coop_challenges WHERE id = p_challenge AND owner_id = me) THEN
    DELETE FROM public.coop_challenges WHERE id = p_challenge;
  ELSE DELETE FROM public.coop_members WHERE challenge_id = p_challenge AND user_id = me;
  END IF;
END $$;

-- Zählt gespeicherte Trainings im Zeitraum, je Person einzeln und erst ab deren Zusage.
CREATE FUNCTION public.coop_list() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object('id', c.id, 'title', c.title, 'exercise', c.exercise_id,
    'goal', c.goal, 'endsAt', c.ends_at, 'owner', c.owner_id = auth.uid(), 'joined', mine.joined_at IS NOT NULL,
    'people', (SELECT jsonb_agg(jsonb_build_object('name', public.alo_name(m.user_id), 'own', m.user_id = auth.uid(),
        'joined', m.joined_at IS NOT NULL, 'count', COALESCE((SELECT sum(w.count) FROM public.workouts w
          WHERE w.user_id = m.user_id AND w.exercise_id::text = c.exercise_id
            AND w.created_at >= m.joined_at AND w.created_at < c.ends_at AND w.created_at <= now()), 0))
        ORDER BY m.joined_at NULLS LAST, m.user_id)
      FROM public.coop_members m WHERE m.challenge_id = c.id)) ORDER BY c.ends_at DESC), '[]'::jsonb)
  FROM public.coop_challenges c JOIN public.coop_members mine ON mine.challenge_id = c.id AND mine.user_id = auth.uid()
  WHERE c.ends_at > now() - interval '30 days'
$$;

-- ALO-158 XP-Verlauf --------------------------------------------------------------------------
CREATE TABLE public.xp_ledger (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount integer NOT NULL,
  balance integer NOT NULL,
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX xp_ledger_user_idx ON public.xp_ledger (user_id, id DESC);
-- Der bisherige Stand bleibt unverändert und wird als erster Eintrag festgehalten.
INSERT INTO public.xp_ledger (user_id, amount, balance, reason)
  SELECT p.id, p.xp, p.xp, 'opening' FROM public.profiles p JOIN auth.users u ON u.id = p.id
  WHERE COALESCE(p.xp, 0) <> 0;

-- Der Grund ist die Funktion, die XP gerade vergibt. Kein Vergabeweg muss dafür geändert werden.
CREATE FUNCTION public.log_xp_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE stack text; source text;
BEGIN
  GET DIAGNOSTICS stack = PG_CONTEXT;
  source := (SELECT m[1] FROM regexp_matches(stack, '(?:PL/pgSQL function |SQL function ")(?:public\.)?([a-z_0-9]+)', 'g')
    WITH ORDINALITY AS f(m, n) WHERE m[1] <> 'log_xp_change' ORDER BY n LIMIT 1);
  INSERT INTO public.xp_ledger (user_id, amount, balance, reason)
    VALUES (NEW.id, COALESCE(NEW.xp, 0) - COALESCE(OLD.xp, 0), COALESCE(NEW.xp, 0), COALESCE(source, 'manual'));
  RETURN NULL;
END $$;
CREATE TRIGGER profiles_xp_ledger AFTER UPDATE OF xp ON public.profiles FOR EACH ROW
  WHEN (OLD.xp IS DISTINCT FROM NEW.xp) EXECUTE FUNCTION public.log_xp_change();

CREATE FUNCTION public.my_xp_history(p_before bigint DEFAULT NULL)
RETURNS TABLE (id bigint, amount integer, balance integer, reason text, created_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT l.id, l.amount, l.balance, l.reason, l.created_at FROM public.xp_ledger l
  WHERE l.user_id = auth.uid() AND l.id < COALESCE(p_before, 9223372036854775807) ORDER BY l.id DESC LIMIT 50
$$;

-- ALO-151 Micro-Challenge-Bonus ------------------------------------------------------------------
-- Fester Bonus von 10 XP, höchstens einmal je UTC-Tag. Das Ziel wird beim ersten Aufruf festgeschrieben.
CREATE TABLE public.micro_challenge_days (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  day date NOT NULL,
  unit text NOT NULL CHECK (unit IN ('reps', 'seconds', 'workouts')),
  target integer NOT NULL,
  awarded_at timestamptz,
  PRIMARY KEY (user_id, day)
);

CREATE FUNCTION public.micro_challenge_sync(p_unit text, p_target integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE me uuid := public.alo_member(); c public.micro_challenge_days%ROWTYPE; done bigint;
  today date := (now() AT TIME ZONE 'UTC')::date; begins timestamptz := date_trunc('day', now(), 'UTC');
BEGIN
  INSERT INTO public.micro_challenge_days VALUES (me, today, p_unit, CASE p_unit
      WHEN 'reps' THEN LEAST(GREATEST(p_target, 5), 1000)
      WHEN 'seconds' THEN LEAST(GREATEST(p_target, 20), 3600) ELSE 1 END, NULL)
    ON CONFLICT DO NOTHING;
  SELECT * INTO c FROM public.micro_challenge_days WHERE user_id = me AND day = today FOR UPDATE;
  SELECT CASE c.unit
      WHEN 'reps' THEN COALESCE(sum(w.count) FILTER (WHERE w.exercise_id::text = 'pushup'), 0)
      WHEN 'seconds' THEN COALESCE(max(w.duration_ms) FILTER (WHERE w.exercise_id::text = 'plank'), 0) / 1000
      ELSE count(*) END INTO done
    FROM public.workouts w WHERE w.user_id = me AND w.created_at >= begins AND w.created_at <= now();
  IF c.awarded_at IS NULL AND done >= c.target THEN
    UPDATE public.micro_challenge_days SET awarded_at = now() WHERE user_id = me AND day = today;
    UPDATE public.profiles SET xp = COALESCE(xp, 0) + 10, level = public.calc_level(COALESCE(xp, 0) + 10),
      updated_at = now() WHERE id = me;
    c.awarded_at := now();
  END IF;
  RETURN jsonb_build_object('unit', c.unit, 'target', c.target, 'done', done, 'awarded', c.awarded_at IS NOT NULL);
END $$;

-- ALO-165 App-Bewertungen ----------------------------------------------------------------------
CREATE TABLE public.app_ratings (
  app_id uuid NOT NULL REFERENCES public.marketplace_apps(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  stars smallint NOT NULL CHECK (stars BETWEEN 1 AND 5),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (app_id, user_id)
);
CREATE FUNCTION public.app_rating(p_app uuid, p_stars integer DEFAULT NULL)
RETURNS TABLE (average numeric, votes integer, mine integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE me uuid := public.alo_member();
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.marketplace_apps WHERE id = p_app AND status = 'published') THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  IF p_stars = 0 THEN DELETE FROM public.app_ratings WHERE app_id = p_app AND user_id = me;
  ELSIF p_stars IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM public.marketplace_apps WHERE id = p_app AND created_by = me) THEN
      RAISE EXCEPTION 'own_app' USING ERRCODE = '42501'; END IF;
    INSERT INTO public.app_ratings VALUES (p_app, me, p_stars, now())
      ON CONFLICT (app_id, user_id) DO UPDATE SET stars = EXCLUDED.stars, updated_at = now();
  END IF;
  RETURN QUERY SELECT round(avg(r.stars), 1), count(*)::int, (max(r.stars) FILTER (WHERE r.user_id = me))::int
    FROM public.app_ratings r WHERE r.app_id = p_app;
END $$;

-- ALO-174 Geteilte Listen -----------------------------------------------------------------------
CREATE TABLE public.shared_lists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 60),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.shared_list_members (
  list_id uuid NOT NULL REFERENCES public.shared_lists(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  PRIMARY KEY (list_id, user_id)
);
CREATE TABLE public.shared_list_items (
  id uuid PRIMARY KEY,
  list_id uuid NOT NULL REFERENCES public.shared_lists(id) ON DELETE CASCADE,
  text text NOT NULL CHECK (char_length(text) BETWEEN 1 AND 120),
  done boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX shared_list_items_list_idx ON public.shared_list_items (list_id, created_at);

CREATE FUNCTION public.on_shared_list(p_list uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT EXISTS (SELECT 1 FROM public.shared_list_members WHERE list_id = p_list AND user_id = auth.uid())
$$;

CREATE FUNCTION public.shared_list_create(p_title text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE me uuid := public.alo_member(); new_id uuid;
BEGIN
  IF (SELECT count(*) FROM public.shared_lists WHERE owner_id = me) >= 20 THEN RAISE EXCEPTION 'too_many_lists'; END IF;
  INSERT INTO public.shared_lists (owner_id, title) VALUES (me, btrim(p_title)) RETURNING id INTO new_id;
  INSERT INTO public.shared_list_members VALUES (new_id, me);
  RETURN new_id;
END $$;

-- p_share: true = Freund aufnehmen, false = entfernen bzw. selbst verlassen; Besitzer beendet die Liste.
CREATE FUNCTION public.shared_list_share(p_list uuid, p_user uuid, p_share boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE me uuid := public.alo_member(); owner uuid;
BEGIN
  SELECT owner_id INTO owner FROM public.shared_lists WHERE id = p_list FOR UPDATE;
  IF p_share THEN
    IF owner IS DISTINCT FROM me OR NOT public.are_friends(me, p_user) THEN
      RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
    IF (SELECT count(*) FROM public.shared_list_members WHERE list_id = p_list) >= 20 THEN
      RAISE EXCEPTION 'too_many_members'; END IF;
    INSERT INTO public.shared_list_members VALUES (p_list, p_user) ON CONFLICT DO NOTHING;
  ELSIF owner = me AND p_user = me THEN DELETE FROM public.shared_lists WHERE id = p_list;
  ELSIF owner = me OR p_user = me THEN
    DELETE FROM public.shared_list_members WHERE list_id = p_list AND user_id = p_user;
  ELSE RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
END $$;

-- Jeder Eintrag wird einzeln geändert. Gleichzeitiges Hinzufügen und Abhaken überschreibt sich nie;
-- eine Wiederholung nach Verbindungsabbruch ändert nichts doppelt.
CREATE FUNCTION public.shared_list_item(p_list uuid, p_item uuid, p_action text, p_text text DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  PERFORM public.alo_member();
  IF NOT public.on_shared_list(p_list) THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  IF p_action = 'add' THEN
    PERFORM 1 FROM public.shared_lists WHERE id = p_list FOR UPDATE;
    IF (SELECT count(*) FROM public.shared_list_items WHERE list_id = p_list) >= 200 THEN RAISE EXCEPTION 'list_full'; END IF;
    INSERT INTO public.shared_list_items (id, list_id, text) VALUES (p_item, p_list, btrim(p_text)) ON CONFLICT DO NOTHING;
  ELSIF p_action IN ('done', 'open') THEN
    UPDATE public.shared_list_items SET done = (p_action = 'done') WHERE id = p_item AND list_id = p_list;
  ELSIF p_action = 'delete' THEN DELETE FROM public.shared_list_items WHERE id = p_item AND list_id = p_list;
  ELSE RAISE EXCEPTION 'invalid_action';
  END IF;
END $$;

CREATE FUNCTION public.my_shared_lists() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object('id', l.id, 'title', l.title, 'owner', l.owner_id = auth.uid(),
    'people', (SELECT jsonb_agg(jsonb_build_object('id', m.user_id, 'name', public.alo_name(m.user_id),
        'own', m.user_id = auth.uid()) ORDER BY m.user_id = l.owner_id DESC, m.user_id)
      FROM public.shared_list_members m WHERE m.list_id = l.id),
    'items', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', i.id, 'text', i.text, 'done', i.done)
        ORDER BY i.done, i.created_at, i.id) FROM public.shared_list_items i WHERE i.list_id = l.id), '[]'::jsonb)
  ) ORDER BY l.created_at DESC), '[]'::jsonb)
  FROM public.shared_lists l WHERE public.on_shared_list(l.id)
$$;

-- ALO-182 Spielstände ---------------------------------------------------------------------------
CREATE TABLE public.game_saves (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  game text NOT NULL CHECK (game ~ '^[a-z0-9-]{1,60}$'),
  slot smallint NOT NULL CHECK (slot BETWEEN 0 AND 2),
  revision integer NOT NULL DEFAULT 1,
  data jsonb NOT NULL CHECK (octet_length(data::text) <= 32768),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, game, slot)
);
CREATE FUNCTION public.game_save_read(p_game text, p_slot integer)
RETURNS TABLE (revision integer, data jsonb, updated_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT s.revision, s.data, s.updated_at FROM public.game_saves s
  WHERE s.user_id = auth.uid() AND s.game = p_game AND s.slot = p_slot
$$;
-- Schreibt nur, wenn das Gerät den aktuellen Stand kannte. NULL = Konflikt, nichts geändert.
CREATE FUNCTION public.game_save_write(p_game text, p_slot integer, p_data jsonb, p_revision integer) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE me uuid := public.alo_member(); saved integer;
BEGIN
  IF COALESCE(p_revision, 0) = 0 THEN
    INSERT INTO public.game_saves (user_id, game, slot, data) VALUES (me, p_game, p_slot, p_data)
      ON CONFLICT DO NOTHING RETURNING revision INTO saved;
  ELSE
    UPDATE public.game_saves SET data = p_data, revision = revision + 1, updated_at = now()
      WHERE user_id = me AND game = p_game AND slot = p_slot AND revision = p_revision RETURNING revision INTO saved;
  END IF;
  RETURN saved;
END $$;

-- ALO-195 Geräte --------------------------------------------------------------------------------
CREATE FUNCTION public.my_sessions() RETURNS TABLE (id uuid, device text, created_at timestamptz,
  last_used timestamptz, current boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT s.id, left(s.user_agent, 300), s.created_at, COALESCE(s.updated_at, s.created_at),
    s.id::text = auth.jwt() ->> 'session_id'
  FROM auth.sessions s WHERE s.user_id = auth.uid() AND (s.not_after IS NULL OR s.not_after > now())
  ORDER BY 5 DESC, 4 DESC LIMIT 50
$$;
CREATE FUNCTION public.end_session(p_session uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  DELETE FROM auth.sessions WHERE id = p_session AND user_id = public.alo_member()
    AND id::text IS DISTINCT FROM auth.jwt() ->> 'session_id';
  RETURN FOUND;
END $$;

-- Blockieren beendet alles Gemeinsame, das nur auf der Freundschaft beruht.
CREATE FUNCTION public.set_block(p_user uuid, p_block boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE me uuid := public.alo_member();
BEGIN
  IF NOT p_block THEN DELETE FROM public.user_blocks WHERE blocker_id = me AND blocked_id = p_user; RETURN; END IF;
  INSERT INTO public.user_blocks (blocker_id, blocked_id) VALUES (me, p_user) ON CONFLICT DO NOTHING;
  DELETE FROM public.friendships WHERE (requester_id = me AND addressee_id = p_user)
    OR (requester_id = p_user AND addressee_id = me);
  DELETE FROM public.club_invitations WHERE (inviter_id = me AND invitee_id = p_user)
    OR (inviter_id = p_user AND invitee_id = me);
  DELETE FROM public.shared_list_members m USING public.shared_lists l
    WHERE l.id = m.list_id AND ((l.owner_id = me AND m.user_id = p_user) OR (l.owner_id = p_user AND m.user_id = me));
  DELETE FROM public.coop_members m USING public.coop_challenges c
    WHERE c.id = m.challenge_id AND ((c.owner_id = me AND m.user_id = p_user) OR (c.owner_id = p_user AND m.user_id = me));
END $$;

-- ALO-138 Herkunft je Gesundheitswert. Bestehende Tage bleiben unverändert und ohne Angabe. ---------
ALTER TABLE public.health_entries ADD COLUMN origins jsonb NOT NULL DEFAULT '{}'::jsonb;
CREATE FUNCTION public.health_entry_origins() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE k text; before jsonb := '{}'; after jsonb := to_jsonb(NEW);
BEGIN
  -- Nur die Datenbank vermerkt die Herkunft; mitgeschickte Angaben zählen nicht.
  NEW.origins := '{}'::jsonb;
  IF TG_OP = 'UPDATE' THEN before := to_jsonb(OLD); NEW.origins := OLD.origins; END IF;
  FOREACH k IN ARRAY ARRAY['steps','active_kcal','sleep_min','weight_kg'] LOOP
    IF TG_OP = 'INSERT' AND COALESCE((after ->> k)::numeric, 0) = 0 THEN CONTINUE; END IF;
    IF (after -> k) IS DISTINCT FROM (before -> k) THEN
      NEW.origins := jsonb_set(NEW.origins, ARRAY[k], to_jsonb(NEW.source)); END IF;
  END LOOP;
  RETURN NEW;
END $$;
CREATE TRIGGER health_entry_origins_trg BEFORE INSERT OR UPDATE ON public.health_entries
  FOR EACH ROW EXECUTE FUNCTION public.health_entry_origins();
CREATE FUNCTION public.my_health_origins() RETURNS TABLE (day date, origins jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT h.day, h.origins FROM public.health_entries h
  WHERE h.user_id = auth.uid() ORDER BY h.day DESC LIMIT 14
$$;

-- ALO-120 Alles an einem Ort --------------------------------------------------------------------
CREATE FUNCTION public.social_overview() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT jsonb_build_object(
    'online', COALESCE((SELECT online FROM public.social_settings WHERE user_id = auth.uid()), false),
    'receipts', COALESCE((SELECT receipts FROM public.social_settings WHERE user_id = auth.uid()), false),
    'typing', COALESCE((SELECT typing FROM public.social_settings WHERE user_id = auth.uid()), false),
    'blocked', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', blocked_id, 'name', public.alo_name(blocked_id))
      ORDER BY created_at DESC) FROM public.user_blocks WHERE blocker_id = auth.uid()), '[]'::jsonb),
    'invitations', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', i.id, 'club', c.name,
        'name', public.alo_name(CASE WHEN i.invitee_id = auth.uid() THEN i.inviter_id ELSE i.invitee_id END),
        'incoming', i.invitee_id = auth.uid(), 'expiresAt', i.expires_at) ORDER BY i.expires_at DESC)
      FROM public.club_invitations i JOIN public.clubs c ON c.id = i.club_id
      WHERE auth.uid() IN (i.invitee_id, i.inviter_id) AND i.expires_at > now()), '[]'::jsonb),
    'activities', (SELECT count(*) FROM public.activity_shares WHERE user_id = auth.uid()),
    'lists', (SELECT count(*) FROM public.shared_list_members m JOIN public.shared_lists l ON l.id = m.list_id
      WHERE l.owner_id = auth.uid() AND m.user_id <> auth.uid()))
$$;
CREATE FUNCTION public.unshare_all_activities() RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  DELETE FROM public.activity_shares WHERE user_id = auth.uid()
$$;

-- Rechte: Tabellen gesperrt, Funktionen nur für angemeldete Konten, Helfer nur intern. ------------
DO $rights$
DECLARE t text; f record;
  callable text[] := ARRAY['alo_2027_features','group_create','my_groups','group_members','group_change',
    'withdraw_message','set_social_settings','chat_presence_sync','set_club_private','invite_to_club',
    'answer_club_invitation','share_activity','activity_feed','report_content','list_content_reports',
    'close_content_report','coop_create','coop_answer','coop_list','my_xp_history','micro_challenge_sync',
    'app_rating','shared_list_create','shared_list_share','shared_list_item','my_shared_lists',
    'game_save_read','game_save_write','my_sessions','end_session','set_block','social_overview',
    'unshare_all_activities','my_health_origins','join_club_by_code','club_league','can_write_chat_upload'];
  internal text[] := ARRAY['alo_member','alo_name','alo_blocked','friendships_block_guard','group_role',
    'log_xp_change','on_shared_list','health_entry_origins'];
BEGIN
  FOREACH t IN ARRAY ARRAY['user_blocks','social_settings','chat_presence','club_invitations','activity_shares',
    'content_reports','coop_challenges','coop_members','xp_ledger','micro_challenge_days','app_ratings',
    'shared_lists','shared_list_members','shared_list_items','game_saves'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', t);
  END LOOP;
  FOR f IN SELECT p.oid::regprocedure AS signature, p.proname FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace AND p.proname = ANY (callable || internal) LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.signature);
    IF f.proname = ANY (callable) THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f.signature); END IF;
  END LOOP;
END $rights$;
COMMIT;
