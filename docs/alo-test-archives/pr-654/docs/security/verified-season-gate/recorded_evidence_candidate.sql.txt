-- OPTIONAL DRAFT FOLLOW-UP to season_reward_candidate.sql. Do not deploy.
-- Requires a separately authorized trusted evidence issuer, not a client or service-role proxy.
BEGIN;
CREATE ROLE alo_activity_evidence_issuer NOLOGIN NOBYPASSRLS NOINHERIT;
GRANT USAGE ON SCHEMA alo_reward_private TO alo_activity_evidence_issuer;
CREATE TABLE alo_reward_private.activity_evidence (
  receipt_id uuid PRIMARY KEY,
  source_namespace text NOT NULL CHECK (length(source_namespace) BETWEEN 1 AND 80),
  source_event_id text NOT NULL CHECK (length(source_event_id) BETWEEN 1 AND 200),
  workout_id uuid NOT NULL UNIQUE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workout_created_at timestamptz NOT NULL,
  verified_count integer NOT NULL CHECK (verified_count BETWEEN 1 AND 1000),
  verified_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source_namespace, source_event_id)
);
ALTER TABLE alo_reward_private.activity_evidence ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE alo_reward_private.activity_evidence FROM PUBLIC, anon, authenticated, service_role;
GRANT INSERT ON TABLE alo_reward_private.activity_evidence TO alo_activity_evidence_issuer;
GRANT SELECT ON TABLE alo_reward_private.activity_evidence TO service_role;
CREATE POLICY evidence_insert ON alo_reward_private.activity_evidence
  FOR INSERT TO alo_activity_evidence_issuer WITH CHECK (true);
CREATE POLICY evidence_read ON alo_reward_private.activity_evidence
  FOR SELECT TO service_role USING (true);
-- The old direct caller-supplied settlement route is no longer callable.
REVOKE ALL ON FUNCTION public.settle_verified_season_workout(uuid,uuid,integer)
  FROM PUBLIC, anon, authenticated, service_role;
CREATE OR REPLACE FUNCTION public.settle_recorded_season_workout(p_receipt_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  proof alo_reward_private.activity_evidence%ROWTYPE;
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
  SELECT * INTO proof FROM alo_reward_private.activity_evidence WHERE receipt_id = p_receipt_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('awarded', false, 'reason', 'no_verified_evidence');
  END IF;
  SELECT * INTO w FROM public.workouts WHERE id = proof.workout_id FOR UPDATE;
  IF NOT FOUND OR w.user_id IS DISTINCT FROM proof.user_id
      OR w.count IS DISTINCT FROM proof.verified_count
      OR w.created_at IS DISTINCT FROM proof.workout_created_at THEN
    RETURN jsonb_build_object('awarded', false, 'reason', 'workout_mismatch');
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
  awarded_points := LEAST(500, proof.verified_count);
  awarded_coins := GREATEST(1, awarded_points / 5);
  INSERT INTO alo_reward_private.season_workout_receipts
    (receipt_id, workout_id, user_id, season_id, verified_count, points, coins)
  VALUES (p_receipt_id, w.id, w.user_id, s.id, proof.verified_count, awarded_points, awarded_coins)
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
REVOKE ALL ON FUNCTION public.settle_recorded_season_workout(uuid)
  FROM PUBLIC, anon, authenticated, alo_activity_evidence_issuer;
GRANT EXECUTE ON FUNCTION public.settle_recorded_season_workout(uuid) TO service_role;
COMMIT;
