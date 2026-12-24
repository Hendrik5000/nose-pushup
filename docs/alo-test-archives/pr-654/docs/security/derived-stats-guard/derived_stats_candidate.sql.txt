-- DRAFT ONLY. Apply to the isolated test database only after separate permission.
-- Preserve reads and server-owned aggregate/achievement trigger behavior.
BEGIN;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.daily_stats FROM PUBLIC, anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.user_challenges FROM PUBLIC, anon, authenticated;
-- The only legitimate direct achievement change is marking one's own notice seen.
REVOKE INSERT, UPDATE, DELETE ON TABLE public.user_achievements FROM PUBLIC, anon, authenticated;
GRANT UPDATE (seen) ON TABLE public.user_achievements TO authenticated;
ALTER FUNCTION public.protect_user_achievements() SECURITY INVOKER;
COMMIT;
