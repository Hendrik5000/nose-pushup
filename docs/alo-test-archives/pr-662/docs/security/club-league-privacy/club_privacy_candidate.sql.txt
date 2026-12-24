-- DRAFT ONLY: no live application. Requires corresponding informed opt-in UI.
BEGIN;
ALTER TABLE public.clubs ADD COLUMN IF NOT EXISTS league_public boolean NOT NULL DEFAULT false;
ALTER TABLE public.club_members ADD COLUMN IF NOT EXISTS league_activity_public boolean NOT NULL DEFAULT false;

-- Members can modify only their own public-league consent; existing membership role/ID
-- cannot be altered via the grant. Grant only the column, not table-level UPDATE.
REVOKE UPDATE ON public.club_members FROM PUBLIC, anon, authenticated;
GRANT UPDATE (league_activity_public) ON public.club_members TO authenticated;
CREATE POLICY club_members_update_own_league_consent ON public.club_members
  FOR UPDATE TO authenticated USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Keep the existing signature for RLS policies but do not reveal another person's
-- membership to an RPC caller. Explicit grant is needed by existing RLS; lock path.
CREATE OR REPLACE FUNCTION public.is_club_member(_club_id uuid,_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT auth.uid() IS NOT NULL AND _user_id = auth.uid()
    AND EXISTS (SELECT 1 FROM public.club_members WHERE club_id = _club_id AND user_id = auth.uid());
$$;
REVOKE ALL ON FUNCTION public.is_club_member(uuid,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_club_member(uuid,uuid) TO authenticated;

-- For the global league, owner opt-in alone is insufficient to disclose others'
-- training. Count and sum only opted-in members, and suppress groups < 3.
-- Keep original RPC shape for callers; private club statistics remain in club_week_stats.
CREATE OR REPLACE FUNCTION public.club_league()
RETURNS TABLE(club_id uuid, name text, color text, members integer, week_reps integer, weekly_goal integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT c.id,c.name,c.color,COUNT(DISTINCT m.user_id)::integer,
    COALESCE(SUM(d.total_reps),0)::integer,c.weekly_goal
  FROM public.clubs c
  JOIN public.club_members m ON m.club_id = c.id AND m.league_activity_public = true
  LEFT JOIN public.daily_stats d ON d.user_id = m.user_id
    AND d.day >= date_trunc('week', CURRENT_DATE)::date
  WHERE auth.uid() IS NOT NULL AND c.league_public = true
  GROUP BY c.id
  HAVING COUNT(DISTINCT m.user_id) >= 3
  ORDER BY 5 DESC,c.id LIMIT 50;
$$;
REVOKE ALL ON FUNCTION public.club_league() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.club_league() TO authenticated;
-- Guest auth sessions remain subject to the same membership/consent boundary;
-- they cannot opt in or edit a different member.
COMMIT;
