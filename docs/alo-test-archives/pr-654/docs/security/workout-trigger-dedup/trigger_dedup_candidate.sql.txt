-- DRAFT ONLY. Not a migration; never run against production without approval.
-- Keep the later canonical triggers. Abort if their exact shape is not confirmed.
BEGIN;
LOCK TABLE public.workouts IN SHARE ROW EXCLUSIVE MODE;
DO $$
DECLARE
  item record;
BEGIN
  FOR item IN SELECT * FROM (VALUES
    ('on_workout_inserted', 'on_workout_inserted_trg', 'public.on_workout_inserted()'),
    ('on_workout_progress_challenges', 'on_workout_progress_challenges_trg', 'public.on_workout_progress_challenges()')
  ) AS p(canonical_name, duplicate_name, function_signature)
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_trigger
      WHERE tgrelid = 'public.workouts'::regclass AND tgname = item.canonical_name
        AND tgfoid = to_regprocedure(item.function_signature)
        AND tgtype = 5 AND tgenabled = 'O' AND NOT tgisinternal
        AND tgqual IS NULL AND tgnargs = 0
    ) THEN
      RAISE EXCEPTION 'Canonical workout trigger not confirmed: %', item.canonical_name;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_catalog.pg_trigger
      WHERE tgrelid = 'public.workouts'::regclass AND tgname = item.duplicate_name) THEN
      IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_trigger
        WHERE tgrelid = 'public.workouts'::regclass AND tgname = item.duplicate_name
          AND tgfoid = to_regprocedure(item.function_signature)
          AND tgtype = 5 AND tgenabled = 'O' AND NOT tgisinternal
          AND tgqual IS NULL AND tgnargs = 0) THEN
        RAISE EXCEPTION 'Unexpected legacy trigger: %', item.duplicate_name;
      END IF;
      EXECUTE format('DROP TRIGGER %I ON public.workouts', item.duplicate_name);
    END IF;
    IF (SELECT count(*) FROM pg_catalog.pg_trigger
      WHERE tgrelid = 'public.workouts'::regclass AND tgfoid = to_regprocedure(item.function_signature)
        AND NOT tgisinternal AND tgenabled IN ('O','A')) <> 1 THEN
      RAISE EXCEPTION 'Unexpected additional workout trigger: %', item.canonical_name;
    END IF;
  END LOOP;
END $$;
COMMIT;
