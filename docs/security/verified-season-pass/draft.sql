-- INACTIVE REVIEW DRAFT. Do not copy into supabase/migrations without approval.
-- Read-only view of existing trusted attestations. No point, coin, item or XP write.
BEGIN;
CREATE FUNCTION public.alo_verified_season_pass(p_season_id uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  me uuid := auth.uid();
  season_start date;
  season_end date;
  events bigint;
BEGIN
  IF me IS NULL OR (auth.jwt()->>'is_anonymous') IS DISTINCT FROM 'false' THEN
    RAISE EXCEPTION 'registered_account_required' USING ERRCODE = '42501';
  END IF;
  SELECT s.starts_on, s.ends_on INTO season_start, season_end
    FROM public.seasons s
    WHERE s.id = p_season_id AND s.active
      AND (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date BETWEEN s.starts_on AND s.ends_on;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'active_season_required' USING ERRCODE = '22023';
  END IF;
  -- Entries have a unique workout_id and can only be written by a trusted
  -- verifier outside the API roles. Never use workouts or legacy season_scores.
  SELECT count(*) INTO events FROM public.verified_season_entries e
    WHERE e.user_id = me
      AND e.verified_at >= season_start::timestamp AT TIME ZONE 'UTC'
      AND e.verified_at < (season_end + 1)::timestamp AT TIME ZONE 'UTC'
      AND e.verified_at <= CURRENT_TIMESTAMP;
  RETURN jsonb_build_object('owner', me, 'seasonId', p_season_id, 'verifiedEvents', events);
END;
$$;
REVOKE ALL ON FUNCTION public.alo_verified_season_pass(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.alo_verified_season_pass(uuid) TO authenticated;
COMMIT;
