-- Inactive until the independent Alo backend is approved and configured.
-- The shared server secret is never stored in this table or returned by RPC.
CREATE TABLE public.alo_openrouter_free_budget (
  id integer PRIMARY KEY CHECK (id=1),
  day_utc date NOT NULL,
  day_count integer NOT NULL CHECK (day_count BETWEEN 0 AND 50),
  minute_utc timestamptz NOT NULL,
  minute_count integer NOT NULL CHECK (minute_count BETWEEN 0 AND 20)
);
ALTER TABLE public.alo_openrouter_free_budget ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.alo_openrouter_free_budget FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.alo_openrouter_free_status(p_account uuid, p_session uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE used integer;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM auth.sessions s JOIN auth.users u ON u.id=s.user_id
    WHERE s.id=p_session AND s.user_id=p_account AND NOT u.is_anonymous
      AND (s.not_after IS NULL OR s.not_after>pg_catalog.now())
  ) THEN RAISE EXCEPTION 'registered_session_required' USING ERRCODE='42501'; END IF;
  SELECT b.day_count INTO used FROM public.alo_openrouter_free_budget b
  WHERE b.id=1 AND b.day_utc=(pg_catalog.now() AT TIME ZONE 'UTC')::date;
  RETURN jsonb_build_object('remaining', 50-COALESCE(used,0), 'limit',50);
END;
$$;

-- Reserve before each upstream call, including failed attempts. Atomic across all instances.
-- No refund, no paid fallback and no ability to change quotas from the client.
CREATE FUNCTION public.alo_openrouter_free_reserve(p_account uuid, p_session uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  now_utc timestamptz := pg_catalog.clock_timestamp();
  d date := (now_utc AT TIME ZONE 'UTC')::date;
  m timestamptz := pg_catalog.date_trunc('minute',now_utc);
  b public.alo_openrouter_free_budget%rowtype;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM auth.sessions s JOIN auth.users u ON u.id=s.user_id
    WHERE s.id=p_session AND s.user_id=p_account AND NOT u.is_anonymous
      AND (s.not_after IS NULL OR s.not_after>pg_catalog.now())
  ) THEN RAISE EXCEPTION 'registered_session_required' USING ERRCODE='42501'; END IF;
  INSERT INTO public.alo_openrouter_free_budget VALUES (1,d,0,m,0) ON CONFLICT(id) DO NOTHING;
  SELECT * INTO b FROM public.alo_openrouter_free_budget WHERE id=1 FOR UPDATE;
  -- Refresh time after obtaining the shared row lock, avoiding a stale-day reset.
  now_utc:=pg_catalog.clock_timestamp(); d:=(now_utc AT TIME ZONE 'UTC')::date; m:=pg_catalog.date_trunc('minute',now_utc);
  IF b.day_utc<>d THEN b.day_count:=0; END IF;
  IF b.minute_utc<>m THEN b.minute_count:=0; END IF;
  IF b.day_count>=50 THEN RETURN jsonb_build_object('allowed',false,'reason','daily','remaining',0); END IF;
  IF b.minute_count>=20 THEN RETURN jsonb_build_object('allowed',false,'reason','minute','remaining',50-b.day_count); END IF;
  UPDATE public.alo_openrouter_free_budget SET day_utc=d,day_count=b.day_count+1,minute_utc=m,minute_count=b.minute_count+1 WHERE id=1;
  RETURN jsonb_build_object('allowed',true,'remaining',49-b.day_count);
END;
$$;
REVOKE ALL ON FUNCTION public.alo_openrouter_free_status(uuid,uuid),public.alo_openrouter_free_reserve(uuid,uuid)
FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.alo_openrouter_free_status(uuid,uuid),public.alo_openrouter_free_reserve(uuid,uuid) TO service_role;
