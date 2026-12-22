-- Requires the existing Nexus friendship/chat-images migrations.
-- Public rooms keep their existing public semantics. Private conversations
-- require current group membership, or an active friendship for a DM.
BEGIN;
DROP POLICY IF EXISTS messages_select_visible ON public.messages;
CREATE POLICY messages_select_visible ON public.messages FOR SELECT TO authenticated
  USING (room_id IS NOT NULL OR public.can_post_in_conversation(conversation_id));

-- Keep search subject to exactly the same RLS as ordinary reads.
CREATE OR REPLACE FUNCTION public.search_messages(q text)
RETURNS SETOF public.messages
LANGUAGE sql STABLE SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
  SELECT m.* FROM public.messages m
  WHERE auth.uid() IS NOT NULL
    AND to_tsvector('german', m.content) @@ plainto_tsquery('german', q)
  ORDER BY m.created_at DESC LIMIT 50;
$$;
REVOKE ALL ON FUNCTION public.search_messages(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.search_messages(text) TO authenticated;

-- Attachments inherit the current chat membership/DM friendship, not historical
-- membership. The existing
-- owner-delete policy remains unchanged; this SELECT rule grants no historical-chat shortcut.
CREATE OR REPLACE FUNCTION public.can_read_chat_upload(p_name text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public AS $$
DECLARE folder_scope text := (storage.foldername(p_name))[2]; target uuid;
BEGIN
  IF auth.uid() IS NULL OR folder_scope IS NULL THEN RETURN false; END IF;
  IF folder_scope !~ '^(conv|room)-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN RETURN false; END IF;
  target := pg_catalog.substr(folder_scope, pg_catalog.strpos(folder_scope, '-') + 1)::uuid;
  IF pg_catalog.left(folder_scope, 5) = 'conv-' THEN
    RETURN public.can_post_in_conversation(target);
  END IF;
  RETURN EXISTS (SELECT 1 FROM public.rooms r WHERE r.id = target);
END;
$$;
REVOKE ALL ON FUNCTION public.can_read_chat_upload(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_read_chat_upload(text) TO authenticated;

DROP POLICY IF EXISTS chat_uploads_select ON storage.objects;
CREATE POLICY chat_uploads_select ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'chat-uploads' AND public.can_read_chat_upload(name));

-- Historical DM membership must not be a separate profile-disclosure path.
CREATE OR REPLACE FUNCTION public.get_chat_display_names(p_user_ids uuid[])
RETURNS TABLE (user_id uuid, display_name text, avatar_url text)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public AS $$
  SELECT p.id, COALESCE(NULLIF(pg_catalog.btrim(p.display_name), ''), 'Mitglied'), p.avatar_url
  FROM public.profiles p
  WHERE p.id = ANY (p_user_ids[1:100]) AND auth.uid() IS NOT NULL
    AND (
      p.id = auth.uid() OR public.are_friends(auth.uid(), p.id)
      OR EXISTS (
        SELECT 1 FROM public.conversation_members a
        JOIN public.conversation_members b ON b.conversation_id = a.conversation_id
        JOIN public.conversations c ON c.id = a.conversation_id
        WHERE a.user_id = auth.uid() AND b.user_id = p.id AND c.kind = 'group'
      )
      OR EXISTS (SELECT 1 FROM public.messages m WHERE m.user_id = p.id AND m.room_id IS NOT NULL)
    );
$$;
REVOKE ALL ON FUNCTION public.get_chat_display_names(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_chat_display_names(uuid[]) TO authenticated;
COMMIT;
