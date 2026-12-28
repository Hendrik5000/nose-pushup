BEGIN;
-- Personal workout rows are editable and are not proof for competitive awards.
-- A trusted verifier must attest the participant and count together. No API role
-- can create an attestation, including service-role workout importers.
CREATE TABLE public.verified_season_entries (
  workout_id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  count integer NOT NULL CHECK (count > 0),
  verified_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE public.verified_season_entries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.verified_season_entries FROM PUBLIC, anon, authenticated, service_role;
REVOKE INSERT, UPDATE, DELETE ON public.season_scores FROM PUBLIC, anon, authenticated;
-- Keep the existing scoring formula. The immutable event survives edits or
-- deletion of a personal log so the same workout cannot be credited twice.
DROP TRIGGER on_workout_season_points ON public.workouts;
CREATE TRIGGER verified_season_points AFTER INSERT ON public.verified_season_entries
  FOR EACH ROW EXECUTE FUNCTION public.on_workout_season_points();
COMMIT;
