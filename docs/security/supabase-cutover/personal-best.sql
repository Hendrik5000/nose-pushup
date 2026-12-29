-- Inactive cutover candidate. Apply only as a reviewed migration, not automatically.
-- Personal records reflect the owner's saved workout rows, not free-form RPC arguments.
-- This function never grants XP, coins, or competition points and never lowers history.
CREATE OR REPLACE FUNCTION public.update_personal_best(
  p_user_id uuid,
  p_exercise_id text,
  p_count integer
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  me uuid := auth.uid();
  recorded integer;
BEGIN
  IF me IS NULL OR p_user_id IS DISTINCT FROM me
    OR COALESCE(auth.jwt() ->> 'is_anonymous', 'false') = 'true' THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  IF p_count IS NULL OR p_count <= 0 OR p_exercise_id IS NULL
    OR char_length(p_exercise_id) NOT BETWEEN 1 AND 120 THEN
    RAISE EXCEPTION 'invalid_personal_best' USING ERRCODE = '22023';
  END IF;
  SELECT max(w.count) INTO recorded
  FROM public.workouts AS w
  WHERE w.user_id = me AND w.exercise_id = p_exercise_id AND w.count > 0;
  IF recorded IS NULL OR p_count > recorded THEN
    RAISE EXCEPTION 'personal_best_requires_saved_workout' USING ERRCODE = '22023';
  END IF;
  UPDATE public.profiles AS p
  SET personal_bests = jsonb_set(COALESCE(p.personal_bests, '{}'::jsonb),
    ARRAY[p_exercise_id], to_jsonb(recorded), true)
  WHERE p.id = me
    AND COALESCE((p.personal_bests ->> p_exercise_id)::integer, 0) < recorded;
END;
$$;
REVOKE ALL ON FUNCTION public.update_personal_best(uuid, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_personal_best(uuid, text, integer) TO authenticated;
