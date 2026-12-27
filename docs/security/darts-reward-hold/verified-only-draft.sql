-- INACTIVE DRAFT. Apply only through the approved database release after review.
-- Preserve the existing migration, claim history, personal XP and match history.
BEGIN;
CREATE OR REPLACE FUNCTION public.claim_darts_match_xp()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $function$
BEGIN
  RAISE EXCEPTION 'Dart XP rewards temporarily unavailable' USING ERRCODE = '42501';
END;
$function$;
REVOKE ALL ON FUNCTION public.claim_darts_match_xp() FROM PUBLIC, anon, authenticated;
COMMIT;
