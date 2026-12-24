-- Draft: run only after isolated schema/behavior verification and explicit DB approval.
-- Profile registration fallback inserts id/display_name in the client. Signup
-- trigger is SECURITY DEFINER and owns creation of default reward values.
BEGIN;
REVOKE INSERT ON TABLE public.profiles FROM PUBLIC, anon, authenticated;
GRANT INSERT (id, display_name, avatar_url) ON public.profiles TO authenticated;

-- This trigger branches on current_user. Under SECURITY DEFINER that is the
-- function owner, so a client can skip the branch if a column grant ever drifts.
-- With invoker rights direct client updates are filtered; legitimate reward
-- functions already run as the trusted owner and retain their update path.
ALTER FUNCTION public.protect_profile_gamification() SECURITY INVOKER;
COMMIT;
