-- Inactive cutover candidate. Existing RLS policies and callers check their own identity.
-- Never allow the callable membership helpers to probe another account's membership.
CREATE OR REPLACE FUNCTION public.is_club_member(_club_id uuid, _user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT auth.uid() IS NOT NULL AND _user_id IS NOT DISTINCT FROM auth.uid()
    AND EXISTS (SELECT 1 FROM public.club_members WHERE club_id = _club_id AND user_id = auth.uid())
$$;
CREATE OR REPLACE FUNCTION public.is_conversation_member(p_conv uuid, p_user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT auth.uid() IS NOT NULL AND p_user IS NOT DISTINCT FROM auth.uid()
    AND EXISTS (SELECT 1 FROM public.conversation_members WHERE conversation_id = p_conv AND user_id = auth.uid())
$$;
REVOKE ALL ON FUNCTION public.is_club_member(uuid, uuid), public.is_conversation_member(uuid, uuid)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_club_member(uuid, uuid), public.is_conversation_member(uuid, uuid)
TO authenticated;

-- Trigger invocation does not require the user's direct EXECUTE grant.
REVOKE EXECUTE ON FUNCTION public.protect_user_achievements() FROM PUBLIC, anon, authenticated;

-- The original authenticated entry point stays compatible with group_create, but a newly
-- created group must always have its creator as owner after the masterplan role column exists.
CREATE OR REPLACE FUNCTION public.create_group(p_name text, p_members uuid[])
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  me uuid := auth.uid();
  conv uuid;
  m uuid;
BEGIN
  IF me IS NULL OR NOT public.is_registered_user() THEN
    RAISE EXCEPTION 'registered_account_required' USING ERRCODE = '42501';
  END IF;
  IF COALESCE(array_length(p_members, 1), 0) > 30 THEN
    RAISE EXCEPTION 'too_many_members';
  END IF;
  FOREACH m IN ARRAY COALESCE(p_members, ARRAY[]::uuid[]) LOOP
    IF m IS NOT NULL AND m <> me AND NOT public.are_friends(me, m) THEN
      RAISE EXCEPTION 'not_friends' USING ERRCODE = '42501';
    END IF;
  END LOOP;
  INSERT INTO public.conversations (kind, name, created_by)
  VALUES ('group', NULLIF(pg_catalog.btrim(p_name), ''), me) RETURNING id INTO conv;
  INSERT INTO public.conversation_members (conversation_id, user_id, role) VALUES (conv, me, 'owner');
  FOREACH m IN ARRAY COALESCE(p_members, ARRAY[]::uuid[]) LOOP
    IF m IS NOT NULL AND m <> me THEN
      INSERT INTO public.conversation_members (conversation_id, user_id) VALUES (conv, m)
      ON CONFLICT DO NOTHING;
    END IF;
  END LOOP;
  RETURN conv;
END;
$$;
REVOKE ALL ON FUNCTION public.create_group(text, uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_group(text, uuid[]) TO authenticated;
