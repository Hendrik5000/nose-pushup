-- Candidate only. The original profiles table remains the authoritative source.
-- The same existing leaderboard fields stay available to registered Alo accounts;
-- no anonymous directory access and no definer view over private profiles.
BEGIN;
CREATE SCHEMA alo_cutover_private;
REVOKE ALL ON SCHEMA alo_cutover_private FROM PUBLIC, anon, authenticated, service_role;
CREATE TABLE alo_cutover_private.profile_rank_projection AS
SELECT id, display_name, avatar_url, level, xp, current_streak, longest_streak,
       best_count, battle_wins, battle_losses, battle_rating
FROM public.profiles WITH NO DATA;
ALTER TABLE alo_cutover_private.profile_rank_projection ADD PRIMARY KEY (id);
ALTER TABLE alo_cutover_private.profile_rank_projection ENABLE ROW LEVEL SECURITY;
CREATE POLICY registered_rank_read ON alo_cutover_private.profile_rank_projection
FOR SELECT TO authenticated
USING ((SELECT auth.uid()) IS NOT NULL AND COALESCE((SELECT auth.jwt())->>'is_anonymous','false') = 'false');
REVOKE ALL ON alo_cutover_private.profile_rank_projection FROM PUBLIC, anon, authenticated, service_role;
GRANT USAGE ON SCHEMA alo_cutover_private TO authenticated, service_role;
GRANT SELECT ON alo_cutover_private.profile_rank_projection TO authenticated, service_role;

CREATE FUNCTION alo_cutover_private.sync_profile_rank() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM alo_cutover_private.profile_rank_projection WHERE id = OLD.id;
    RETURN OLD;
  END IF;
  INSERT INTO alo_cutover_private.profile_rank_projection
    (id, display_name, avatar_url, level, xp, current_streak, longest_streak,
     best_count, battle_wins, battle_losses, battle_rating)
  VALUES (NEW.id, NEW.display_name, NEW.avatar_url, NEW.level, NEW.xp,
          NEW.current_streak, NEW.longest_streak, NEW.best_count,
          NEW.battle_wins, NEW.battle_losses, NEW.battle_rating)
  ON CONFLICT (id) DO UPDATE SET
    display_name = EXCLUDED.display_name, avatar_url = EXCLUDED.avatar_url,
    level = EXCLUDED.level, xp = EXCLUDED.xp, current_streak = EXCLUDED.current_streak,
    longest_streak = EXCLUDED.longest_streak, best_count = EXCLUDED.best_count,
    battle_wins = EXCLUDED.battle_wins, battle_losses = EXCLUDED.battle_losses,
    battle_rating = EXCLUDED.battle_rating;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION alo_cutover_private.sync_profile_rank() FROM PUBLIC, anon, authenticated, service_role;

-- Block concurrent profile writes only for the short, atomic seed/trigger installation.
LOCK TABLE public.profiles IN SHARE ROW EXCLUSIVE MODE;
INSERT INTO alo_cutover_private.profile_rank_projection
SELECT id, display_name, avatar_url, level, xp, current_streak, longest_streak,
       best_count, battle_wins, battle_losses, battle_rating
FROM public.profiles;
CREATE TRIGGER alo_sync_profile_rank
AFTER INSERT OR UPDATE OF display_name, avatar_url, level, xp, current_streak,
  longest_streak, best_count, battle_wins, battle_losses, battle_rating OR DELETE
ON public.profiles FOR EACH ROW EXECUTE FUNCTION alo_cutover_private.sync_profile_rank();

CREATE OR REPLACE VIEW public.public_profiles WITH (security_invoker = true) AS
SELECT id, display_name, avatar_url, level, xp, current_streak, longest_streak,
       best_count, battle_wins, battle_losses, battle_rating
FROM alo_cutover_private.profile_rank_projection;
REVOKE ALL ON public.public_profiles FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.public_profiles TO authenticated, service_role;
COMMIT;
