-- INACTIVE DRAFT. Apply only through an approved migration of its own.
-- NOT VALID: rows that exist already are neither checked nor changed.
ALTER TABLE public.workouts
  ADD CONSTRAINT workouts_plank_duration_limit
  CHECK (exercise_id <> 'plank' OR duration_ms <= 3600000) NOT VALID;
