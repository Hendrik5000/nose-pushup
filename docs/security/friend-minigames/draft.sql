-- ALO-187: inactive, isolated candidate; not an approved migration.
CREATE TABLE public.friend_minigame_rounds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  friendship_id uuid NOT NULL REFERENCES public.friendships(id) ON DELETE CASCADE,
  host_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  guest_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  board text NOT NULL DEFAULT '.........' CHECK (board ~ '^[.XO]{9}$'),
  phase text NOT NULL DEFAULT 'pending' CHECK (phase IN ('pending','active','finished','cancelled')),
  revision integer NOT NULL DEFAULT 0 CHECK (revision BETWEEN 0 AND 12),
  winner text CHECK (winner IN ('X','O','draw')),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (host_id <> guest_id)
);
CREATE UNIQUE INDEX friend_minigame_one_open_pair ON public.friend_minigame_rounds
  (least(host_id,guest_id), greatest(host_id,guest_id)) WHERE phase IN ('pending','active');
CREATE INDEX friend_minigame_host ON public.friend_minigame_rounds(host_id,updated_at DESC);
CREATE INDEX friend_minigame_guest ON public.friend_minigame_rounds(guest_id,updated_at DESC);

ALTER TABLE public.friend_minigame_rounds ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.friend_minigame_rounds FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.friend_minigame_rounds TO authenticated;
GRANT INSERT (friendship_id,host_id,guest_id), UPDATE (board,phase,revision) ON public.friend_minigame_rounds TO authenticated;

-- The existing friendship SELECT policy permits only the two participants.
CREATE POLICY friend_minigame_read ON public.friend_minigame_rounds FOR SELECT TO authenticated
USING (
  (SELECT auth.uid()) IN (host_id,guest_id)
  AND coalesce((SELECT auth.jwt())->>'is_anonymous','true') = 'false'
  AND EXISTS (SELECT 1 FROM public.friendships f WHERE f.id=friendship_id AND f.status='accepted'
    AND ((f.requester_id=host_id AND f.addressee_id=guest_id)
      OR (f.requester_id=guest_id AND f.addressee_id=host_id)))
);
CREATE POLICY friend_minigame_invite ON public.friend_minigame_rounds FOR INSERT TO authenticated
WITH CHECK (
  host_id=(SELECT auth.uid())
  AND coalesce((SELECT auth.jwt())->>'is_anonymous','true') = 'false'
  AND EXISTS (SELECT 1 FROM public.friendships f WHERE f.id=friendship_id AND f.status='accepted'
    AND ((f.requester_id=host_id AND f.addressee_id=guest_id)
      OR (f.requester_id=guest_id AND f.addressee_id=host_id)))
);
CREATE POLICY friend_minigame_update ON public.friend_minigame_rounds FOR UPDATE TO authenticated
USING (
  (SELECT auth.uid()) IN (host_id,guest_id)
  AND coalesce((SELECT auth.jwt())->>'is_anonymous','true') = 'false'
  AND EXISTS (SELECT 1 FROM public.friendships f WHERE f.id=friendship_id AND f.status='accepted'
    AND ((f.requester_id=host_id AND f.addressee_id=guest_id)
      OR (f.requester_id=guest_id AND f.addressee_id=host_id)))
)
WITH CHECK (
  (SELECT auth.uid()) IN (host_id,guest_id)
  AND coalesce((SELECT auth.jwt())->>'is_anonymous','true') = 'false'
  AND EXISTS (SELECT 1 FROM public.friendships f WHERE f.id=friendship_id AND f.status='accepted'
    AND ((f.requester_id=host_id AND f.addressee_id=guest_id)
      OR (f.requester_id=guest_id AND f.addressee_id=host_id)))
);

CREATE FUNCTION public.friend_minigame_validate()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
  player text;
  marks integer;
  changed integer := 0;
  i integer;
  line integer[];
  lines integer[][] := ARRAY[[1,2,3],[4,5,6],[7,8,9],[1,4,7],[2,5,8],[3,6,9],[1,5,9],[3,5,7]];
BEGIN
  IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'is_anonymous','true') <> 'false'
    OR auth.uid() NOT IN (OLD.host_id,OLD.guest_id) THEN RAISE EXCEPTION 'not authorized'; END IF;
  IF NEW.revision <> OLD.revision + 1 THEN RAISE EXCEPTION 'stale revision'; END IF;
  IF OLD.phase NOT IN ('pending','active') THEN RAISE EXCEPTION 'round closed'; END IF;
  IF NEW.board IS NULL OR NEW.board !~ '^[.XO]{9}$' THEN RAISE EXCEPTION 'invalid board'; END IF;
  -- Both parties may explicitly abandon, but only the invitee can start the match.
  IF NEW.phase='cancelled' AND NEW.board=OLD.board THEN
    NEW.updated_at:=statement_timestamp(); RETURN NEW;
  END IF;
  IF OLD.phase='pending' THEN
    IF NEW.phase<>'active' OR auth.uid()<>OLD.guest_id OR NEW.board<>OLD.board THEN
      RAISE EXCEPTION 'invitee must accept before playing';
    END IF;
    NEW.updated_at:=statement_timestamp(); RETURN NEW;
  END IF;
  IF NEW.phase<>'active' THEN RAISE EXCEPTION 'outcome is server controlled'; END IF;
  -- Use the number of already played marks, not the number of empty cells.
  marks:=char_length(replace(OLD.board,'.',''));
  player:=CASE WHEN marks%2=0 THEN 'X' ELSE 'O' END;
  IF auth.uid()<>(CASE WHEN player='X' THEN OLD.host_id ELSE OLD.guest_id END) THEN
    RAISE EXCEPTION 'not your turn';
  END IF;
  FOR i IN 1..9 LOOP
    IF substr(NEW.board,i,1)<>substr(OLD.board,i,1) THEN
      IF substr(OLD.board,i,1)<>'.' OR substr(NEW.board,i,1)<>player THEN
        RAISE EXCEPTION 'invalid move';
      END IF;
      changed:=changed+1;
    END IF;
  END LOOP;
  IF changed<>1 THEN RAISE EXCEPTION 'exactly one move required'; END IF;
  FOREACH line SLICE 1 IN ARRAY lines LOOP
    IF substr(NEW.board,line[1],1)=player AND substr(NEW.board,line[2],1)=player
      AND substr(NEW.board,line[3],1)=player THEN
      NEW.phase:='finished'; NEW.winner:=player; EXIT;
    END IF;
  END LOOP;
  IF NEW.phase='active' AND position('.' IN NEW.board)=0 THEN
    NEW.phase:='finished'; NEW.winner:='draw';
  END IF;
  NEW.updated_at:=statement_timestamp();
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.friend_minigame_validate() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER friend_minigame_validate_trg BEFORE UPDATE ON public.friend_minigame_rounds
FOR EACH ROW EXECUTE FUNCTION public.friend_minigame_validate();
