-- DRAFT ONLY: not under supabase/migrations; no production application.
-- Requires a server-owned, independently verified workout receipt issuer.
-- Existing personally logged workouts remain writable. Old totals are not
-- reset or declared verified by this candidate.
BEGIN;
CREATE SCHEMA IF NOT EXISTS alo_reward_private;
REVOKE ALL ON SCHEMA alo_reward_private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA alo_reward_private TO service_role;

CREATE TABLE IF NOT EXISTS alo_reward_private.season_workout_receipts (
  receipt_id uuid PRIMARY KEY,
  workout_id uuid NOT NULL UNIQUE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  season_id uuid NOT NULL REFERENCES public.seasons(id) ON DELETE RESTRICT,
  verified_count integer NOT NULL CHECK (verified_count BETWEEN 1 AND 1000),
  points integer NOT NULL CHECK (points BETWEEN 1 AND 500),
  coins integer NOT NULL CHECK (coins >= 1),
  settled_at timestamptz NOT NULL DEFAULT now()
);
-- Keep receipts even if the personal log entry is deleted. This prevents
-- reuse of a receipt after deletion and recreation of a workout.
ALTER TABLE alo_reward_private.season_workout_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE alo_reward_private.season_workout_receipts FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON TABLE alo_reward_private.season_workout_receipts TO service_role;
CREATE POLICY season_receipts_server_only ON alo_reward_private.season_workout_receipts
  FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Free-form self-reported data must never directly award season points/coins.
DROP TRIGGER IF EXISTS on_workout_season_points ON public.workouts;

CREATE OR REPLACE FUNCTION public.settle_verified_season_workout(
  p_workout_id uuid, p_receipt_id uuid, p_verified_count integer
) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  w public.workouts%ROWTYPE;
  s public.seasons%ROWTYPE;
  awarded_points integer;
  awarded_coins integer;
  total_points integer;
  inserted_count integer;
BEGIN
  IF current_user <> 'service_role' THEN
    RAISE EXCEPTION 'Trusted reward service required' USING ERRCODE = '42501';
  END IF;
  IF p_workout_id IS NULL OR p_receipt_id IS NULL OR p_verified_count IS NULL
      OR p_verified_count NOT BETWEEN 1 AND 1000 THEN
    RAISE EXCEPTION 'Invalid verified activity receipt';
  END IF;
  SELECT * INTO w FROM public.workouts WHERE id = p_workout_id FOR UPDATE;
  IF NOT FOUND OR w.count <> p_verified_count THEN
    RAISE EXCEPTION 'Verified count does not match workout';
  END IF;
  -- Settle only in the currently active season and only for a workout dated
  -- within it. A trusted issuer must separately validate time and ownership.
  SELECT * INTO s FROM public.seasons WHERE active
      AND CURRENT_DATE BETWEEN starts_on AND ends_on
      AND (w.created_at AT TIME ZONE 'UTC')::date BETWEEN starts_on AND ends_on
    ORDER BY starts_on DESC, id LIMIT 1;
  IF NOT FOUND THEN RETURN jsonb_build_object('awarded', false, 'reason', 'no_active_season'); END IF;
  PERFORM 1 FROM public.profiles WHERE id = w.user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Workout profile not found'; END IF;
  awarded_points := LEAST(500, p_verified_count);
  awarded_coins := GREATEST(1, awarded_points / 5);
  INSERT INTO alo_reward_private.season_workout_receipts
    (receipt_id, workout_id, user_id, season_id, verified_count, points, coins)
  VALUES (p_receipt_id, w.id, w.user_id, s.id, p_verified_count, awarded_points, awarded_coins)
  ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS inserted_count = ROW_COUNT;
  IF inserted_count = 0 THEN RETURN jsonb_build_object('awarded', false, 'reason', 'already_settled'); END IF;

  INSERT INTO public.season_scores (season_id,user_id,points)
    VALUES (s.id,w.user_id,awarded_points)
  ON CONFLICT (season_id,user_id) DO UPDATE
    SET points = public.season_scores.points + EXCLUDED.points, updated_at = now()
  RETURNING points INTO total_points;
  UPDATE public.season_scores SET league = CASE
      WHEN total_points >= 3000 THEN 'elite' WHEN total_points >= 1500 THEN 'gold'
      WHEN total_points >= 500 THEN 'silver' ELSE 'bronze' END
    WHERE season_id = s.id AND user_id = w.user_id;
  UPDATE public.profiles SET coins = coins + awarded_coins, updated_at = now() WHERE id = w.user_id;
  RETURN jsonb_build_object('awarded', true, 'points', awarded_points, 'coins', awarded_coins);
END;
$$;
REVOKE ALL ON FUNCTION public.settle_verified_season_workout(uuid,uuid,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_verified_season_workout(uuid,uuid,integer) TO service_role;
COMMIT;
