-- OPTIONAL DRAFT: apply only after club_privacy_candidate.sql in the offline fixture.
-- Preserve old membership fields while making each member's consent private.
BEGIN;
REVOKE SELECT ON public.club_members FROM PUBLIC, anon, authenticated;
REVOKE SELECT (league_activity_public) ON public.club_members FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, club_id, user_id, role, created_at) ON public.club_members TO authenticated;
CREATE OR REPLACE FUNCTION public.club_league_consent(_club_id uuid)
RETURNS TABLE(club_public boolean, activity_public boolean, owner boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT c.league_public, m.league_activity_public, c.owner_id = auth.uid()
  FROM public.clubs c
  JOIN public.club_members m ON m.club_id = c.id
  WHERE auth.uid() IS NOT NULL AND m.user_id = auth.uid() AND c.id = _club_id;
$$;
REVOKE ALL ON FUNCTION public.club_league_consent(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.club_league_consent(uuid) TO authenticated;
COMMIT;
