CREATE OR REPLACE FUNCTION public.list_my_sessions()
RETURNS TABLE(session_id uuid, user_agent text, created_at timestamptz, last_active_at timestamptz, is_current boolean)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT s.id,
         s.user_agent,
         s.created_at,
         COALESCE(s.refreshed_at::timestamptz, s.updated_at, s.created_at),
         s.id::text = (auth.jwt() ->> 'session_id')
  FROM auth.sessions s
  WHERE s.user_id = auth.uid()
    AND (s.not_after IS NULL OR s.not_after > now())
  ORDER BY 4 DESC NULLS LAST
  LIMIT 50;
$$;

REVOKE ALL ON FUNCTION public.list_my_sessions() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_my_sessions() TO authenticated;
