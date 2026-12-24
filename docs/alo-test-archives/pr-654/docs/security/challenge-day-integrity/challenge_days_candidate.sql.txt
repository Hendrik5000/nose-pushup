-- Isolated security/accuracy proposal; not an automatic migration.
BEGIN;
DO $guard$
DECLARE actual record;
BEGIN
  SELECT p.prosrc, p.prosecdef, p.proconfig INTO actual FROM pg_catalog.pg_proc p
    WHERE p.oid = to_regprocedure('public.on_workout_progress_challenges()');
  IF NOT FOUND OR NOT actual.prosecdef OR
     actual.proconfig IS DISTINCT FROM ARRAY['search_path=public']::text[] OR
     (actual.prosrc IS DISTINCT FROM $old$
DECLARE
  _today date := (NEW.created_at AT TIME ZONE 'UTC')::date;
  _c public.challenges%ROWTYPE;
  _period_start date;
  _delta integer;
  _uc_id uuid;
  _new_progress integer;
  _was_completed timestamptz;
  _prev_best integer;
BEGIN
  SELECT best_count INTO _prev_best FROM public.profiles WHERE id = NEW.user_id;
  IF _prev_best IS NULL THEN _prev_best := 0; END IF;

  FOR _c IN SELECT * FROM public.challenges WHERE active = true LOOP
    -- Exercise filter (nullable = any exercise)
    IF _c.exercise_id IS NOT NULL AND _c.exercise_id <> NEW.exercise_id THEN
      CONTINUE;
    END IF;

    _period_start := public.challenge_period_start(_c.period, _today);

    _delta := CASE _c.goal_type
      WHEN 'reps' THEN NEW.count
      WHEN 'sessions' THEN 1
      WHEN 'duration_sec' THEN GREATEST(0, (NEW.duration_ms / 1000)::int)
      WHEN 'pr' THEN CASE WHEN NEW.count > _prev_best THEN 1 ELSE 0 END
      WHEN 'streak' THEN 1  -- any workout today ticks streak-hold
      ELSE 0
    END;

    IF _delta <= 0 THEN CONTINUE; END IF;

    INSERT INTO public.user_challenges (user_id, challenge_id, period_start, progress)
    VALUES (NEW.user_id, _c.id, _period_start, 0)
    ON CONFLICT (user_id, challenge_id, period_start) DO NOTHING;

    SELECT id, completed_at INTO _uc_id, _was_completed
    FROM public.user_challenges
    WHERE user_id = NEW.user_id AND challenge_id = _c.id AND period_start = _period_start;

    IF _was_completed IS NOT NULL THEN CONTINUE; END IF;

    _new_progress := LEAST(_c.goal_value, (SELECT progress FROM public.user_challenges WHERE id = _uc_id) + _delta);

    IF _new_progress >= _c.goal_value THEN
      UPDATE public.user_challenges
        SET progress = _c.goal_value, completed_at = now(), updated_at = now()
        WHERE id = _uc_id;
      -- Bonus XP
      UPDATE public.profiles
        SET xp = xp + _c.xp_reward,
            level = public.calc_level(xp + _c.xp_reward),
            updated_at = now()
        WHERE id = NEW.user_id;
    ELSE
      UPDATE public.user_challenges
        SET progress = _new_progress, updated_at = now()
        WHERE id = _uc_id;
    END IF;
  END LOOP;

  RETURN NEW;
END;
$old$ AND
      actual.prosrc IS DISTINCT FROM $new$
DECLARE
  _today date := (NEW.created_at AT TIME ZONE 'UTC')::date;
  _c public.challenges%ROWTYPE;
  _period_start date;
  _delta integer;
  _uc_id uuid;
  _new_progress integer;
  _prior_progress integer;
  _was_completed timestamptz;
  _prev_best integer;
BEGIN
  SELECT best_count INTO _prev_best FROM public.profiles WHERE id = NEW.user_id;
  IF _prev_best IS NULL THEN _prev_best := 0; END IF;

  FOR _c IN SELECT * FROM public.challenges WHERE active = true LOOP
    -- Exercise filter (nullable = any exercise)
    IF _c.exercise_id IS NOT NULL AND _c.exercise_id <> NEW.exercise_id THEN
      CONTINUE;
    END IF;

    _period_start := public.challenge_period_start(_c.period, _today);

    _delta := CASE _c.goal_type
      WHEN 'reps' THEN NEW.count
      WHEN 'sessions' THEN 1
      WHEN 'duration_sec' THEN GREATEST(0, (NEW.duration_ms / 1000)::int)
      WHEN 'pr' THEN CASE WHEN NEW.count > _prev_best THEN 1 ELSE 0 END
      WHEN 'streak' THEN 1  -- any workout today ticks streak-hold
      ELSE 0
    END;

    IF _delta <= 0 THEN CONTINUE; END IF;

    INSERT INTO public.user_challenges (user_id, challenge_id, period_start, progress)
    VALUES (NEW.user_id, _c.id, _period_start, 0)
    ON CONFLICT (user_id, challenge_id, period_start) DO NOTHING;

    -- Serialize progress and completion for each account/challenge/period.
    SELECT id, completed_at, progress INTO _uc_id, _was_completed, _prior_progress
    FROM public.user_challenges
    WHERE user_id = NEW.user_id AND challenge_id = _c.id AND period_start = _period_start
    FOR UPDATE;

    IF _was_completed IS NOT NULL THEN CONTINUE; END IF;

    IF _c.id = 'weekly_5_days' AND _c.period = 'weekly' AND _c.goal_type = 'sessions' THEN
      -- This specific catalog entry promises different UTC training days, not sessions.
      SELECT LEAST(_c.goal_value, COUNT(DISTINCT (w.created_at AT TIME ZONE 'UTC')::date)::integer)
      INTO _new_progress
      FROM public.workouts w
      WHERE w.user_id = NEW.user_id
        AND w.created_at >= (_period_start::timestamp AT TIME ZONE 'UTC')
        AND w.created_at < ((_period_start + 7)::timestamp AT TIME ZONE 'UTC');
    ELSE
      _new_progress := LEAST(_c.goal_value, _prior_progress + _delta);
    END IF;

    IF _new_progress >= _c.goal_value THEN
      UPDATE public.user_challenges
        SET progress = _c.goal_value, completed_at = now(), updated_at = now()
        WHERE id = _uc_id;
      -- Bonus XP
      UPDATE public.profiles
        SET xp = xp + _c.xp_reward,
            level = public.calc_level(xp + _c.xp_reward),
            updated_at = now()
        WHERE id = NEW.user_id;
    ELSE
      UPDATE public.user_challenges
        SET progress = _new_progress, updated_at = now()
        WHERE id = _uc_id;
    END IF;
  END LOOP;

  RETURN NEW;
END;
$new$) THEN
    RAISE EXCEPTION 'Unexpected workout challenge function definition; review before migration';
  END IF;
END;
$guard$;
CREATE OR REPLACE FUNCTION public.on_workout_progress_challenges()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _today date := (NEW.created_at AT TIME ZONE 'UTC')::date;
  _c public.challenges%ROWTYPE;
  _period_start date;
  _delta integer;
  _uc_id uuid;
  _new_progress integer;
  _prior_progress integer;
  _was_completed timestamptz;
  _prev_best integer;
BEGIN
  SELECT best_count INTO _prev_best FROM public.profiles WHERE id = NEW.user_id;
  IF _prev_best IS NULL THEN _prev_best := 0; END IF;

  FOR _c IN SELECT * FROM public.challenges WHERE active = true LOOP
    -- Exercise filter (nullable = any exercise)
    IF _c.exercise_id IS NOT NULL AND _c.exercise_id <> NEW.exercise_id THEN
      CONTINUE;
    END IF;

    _period_start := public.challenge_period_start(_c.period, _today);

    _delta := CASE _c.goal_type
      WHEN 'reps' THEN NEW.count
      WHEN 'sessions' THEN 1
      WHEN 'duration_sec' THEN GREATEST(0, (NEW.duration_ms / 1000)::int)
      WHEN 'pr' THEN CASE WHEN NEW.count > _prev_best THEN 1 ELSE 0 END
      WHEN 'streak' THEN 1  -- any workout today ticks streak-hold
      ELSE 0
    END;

    IF _delta <= 0 THEN CONTINUE; END IF;

    INSERT INTO public.user_challenges (user_id, challenge_id, period_start, progress)
    VALUES (NEW.user_id, _c.id, _period_start, 0)
    ON CONFLICT (user_id, challenge_id, period_start) DO NOTHING;

    -- Serialize progress and completion for each account/challenge/period.
    SELECT id, completed_at, progress INTO _uc_id, _was_completed, _prior_progress
    FROM public.user_challenges
    WHERE user_id = NEW.user_id AND challenge_id = _c.id AND period_start = _period_start
    FOR UPDATE;

    IF _was_completed IS NOT NULL THEN CONTINUE; END IF;

    IF _c.id = 'weekly_5_days' AND _c.period = 'weekly' AND _c.goal_type = 'sessions' THEN
      -- This specific catalog entry promises different UTC training days, not sessions.
      SELECT LEAST(_c.goal_value, COUNT(DISTINCT (w.created_at AT TIME ZONE 'UTC')::date)::integer)
      INTO _new_progress
      FROM public.workouts w
      WHERE w.user_id = NEW.user_id
        AND w.created_at >= (_period_start::timestamp AT TIME ZONE 'UTC')
        AND w.created_at < ((_period_start + 7)::timestamp AT TIME ZONE 'UTC');
    ELSE
      _new_progress := LEAST(_c.goal_value, _prior_progress + _delta);
    END IF;

    IF _new_progress >= _c.goal_value THEN
      UPDATE public.user_challenges
        SET progress = _c.goal_value, completed_at = now(), updated_at = now()
        WHERE id = _uc_id;
      -- Bonus XP
      UPDATE public.profiles
        SET xp = xp + _c.xp_reward,
            level = public.calc_level(xp + _c.xp_reward),
            updated_at = now()
        WHERE id = NEW.user_id;
    ELSE
      UPDATE public.user_challenges
        SET progress = _new_progress, updated_at = now()
        WHERE id = _uc_id;
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$;
COMMIT;
