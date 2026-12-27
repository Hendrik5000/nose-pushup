CREATE TABLE public.darts_xp_claims (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  last_claimed_at timestamptz NOT NULL
);

ALTER TABLE public.darts_xp_claims ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.darts_xp_claims FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.claim_darts_match_xp()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  _user_id uuid := auth.uid();
  _now timestamptz := clock_timestamp();
  _new_xp integer;
BEGIN
  IF _user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
  END IF;

  IF NOT COALESCE(public.has_global_role('admin'), false) THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.darts_xp_claims (user_id, last_claimed_at)
  VALUES (_user_id, _now)
  ON CONFLICT (user_id) DO UPDATE
    SET last_claimed_at = EXCLUDED.last_claimed_at
    WHERE public.darts_xp_claims.last_claimed_at <= EXCLUDED.last_claimed_at - INTERVAL '24 hours'
  RETURNING last_claimed_at INTO _now;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'cooldown', 'xp_awarded', 0);
  END IF;

  UPDATE public.profiles
  SET xp = COALESCE(profiles.xp, 0) + 20,
      level = public.calc_level(COALESCE(profiles.xp, 0) + 20),
      updated_at = clock_timestamp()
  WHERE id = _user_id
  RETURNING xp INTO _new_xp;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile unavailable';
  END IF;

  RETURN jsonb_build_object('status', 'awarded', 'xp_awarded', 20, 'xp_total', _new_xp);
END;
$function$;

REVOKE ALL ON FUNCTION public.claim_darts_match_xp() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_darts_match_xp() TO authenticated;
