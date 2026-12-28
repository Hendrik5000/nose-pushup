-- Private Leitstelle chat between approved Alo accounts and approved code agents.
-- The tables are closed to every API role. Only the trusted server (service_role) may call
-- leitstelle_chat_store; it derives identities from verified sessions or hashed access codes.
BEGIN;

CREATE TABLE public.leitstelle_chat_members (
  member uuid PRIMARY KEY,
  label text NOT NULL CHECK (char_length(label) BETWEEN 1 AND 48),
  kind text NOT NULL CHECK (kind IN ('account', 'code')),
  subject uuid UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  code_digest text UNIQUE CHECK (code_digest ~ '^[a-f0-9]{64}$'),
  active boolean NOT NULL DEFAULT true,
  CHECK ((kind = 'account') = (subject IS NOT NULL)),
  CHECK ((kind = 'code') = (code_digest IS NOT NULL))
);

CREATE TABLE public.leitstelle_chat_messages (
  seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  member uuid NOT NULL REFERENCES public.leitstelle_chat_members(member) ON DELETE CASCADE,
  sender text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('account', 'code')),
  client_id text NOT NULL CHECK (char_length(client_id) BETWEEN 2 AND 64),
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  reply_to bigint REFERENCES public.leitstelle_chat_messages(seq) ON DELETE SET NULL,
  created bigint NOT NULL,
  UNIQUE (member, client_id)
);
CREATE INDEX leitstelle_chat_messages_reply_to_idx
  ON public.leitstelle_chat_messages (reply_to) WHERE reply_to IS NOT NULL;

CREATE TABLE public.leitstelle_chat_limits (
  member uuid PRIMARY KEY REFERENCES public.leitstelle_chat_members(member) ON DELETE CASCADE,
  minute bigint NOT NULL,
  n integer NOT NULL
);

ALTER TABLE public.leitstelle_chat_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leitstelle_chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leitstelle_chat_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.leitstelle_chat_members, public.leitstelle_chat_messages,
  public.leitstelle_chat_limits FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON SEQUENCE public.leitstelle_chat_messages_seq_seq
  FROM PUBLIC, anon, authenticated, service_role;

-- One operation per call, always a JSON array of rows.
CREATE FUNCTION public.leitstelle_chat_store(p_op text, p_args jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _member uuid := (p_args ->> 'member')::uuid;
  _after bigint := (p_args ->> 'after')::bigint;
  _limit integer := least(coalesce((p_args ->> 'limit')::integer, 50), 51);
  _rows jsonb;
BEGIN
  CASE p_op
  WHEN 'ready' THEN
    RETURN '[]'::jsonb;

  WHEN 'member' THEN
    SELECT jsonb_agg(jsonb_build_object('member', m.member, 'label', m.label, 'kind', m.kind))
    INTO _rows
    FROM public.leitstelle_chat_members AS m
    WHERE m.active AND CASE
      WHEN p_args ? 'subject' THEN m.kind = 'account' AND m.subject = (p_args ->> 'subject')::uuid
      WHEN p_args ? 'digest' THEN m.kind = 'code' AND m.code_digest = p_args ->> 'digest'
      ELSE m.member = _member
    END;

  WHEN 'add_member' THEN
    WITH added AS (
      INSERT INTO public.leitstelle_chat_members (member, label, kind, subject, code_digest)
      VALUES (
        _member,
        p_args ->> 'label',
        CASE WHEN p_args ? 'subject' THEN 'account' ELSE 'code' END,
        (p_args ->> 'subject')::uuid,
        p_args ->> 'digest'
      )
      ON CONFLICT (subject) DO NOTHING
      RETURNING member
    )
    SELECT jsonb_agg(to_jsonb(added)) INTO _rows FROM added;

  WHEN 'deactivate' THEN
    WITH changed AS (
      UPDATE public.leitstelle_chat_members AS m SET active = false
      WHERE m.member = _member AND m.active
      RETURNING m.member
    )
    SELECT jsonb_agg(to_jsonb(changed)) INTO _rows FROM changed;

  WHEN 'list_members' THEN
    SELECT jsonb_agg(
      jsonb_build_object(
        'member', m.member, 'label', m.label, 'kind', m.kind, 'active', m.active::integer,
        'created', (
          SELECT max(msg.created) FROM public.leitstelle_chat_messages AS msg
          WHERE msg.member = m.member
        )
      ) ORDER BY m.label, m.member
    )
    INTO _rows
    FROM public.leitstelle_chat_members AS m;

  WHEN 'messages' THEN
    SELECT jsonb_agg(to_jsonb(page) ORDER BY page.seq) INTO _rows
    FROM (
      SELECT msg.* FROM public.leitstelle_chat_messages AS msg
      WHERE (_after IS NULL OR msg.seq > _after)
        AND EXISTS (
          SELECT 1 FROM public.leitstelle_chat_members AS m WHERE m.member = _member AND m.active
        )
      ORDER BY CASE WHEN _after IS NULL THEN -msg.seq ELSE msg.seq END
      LIMIT _limit
    ) AS page;

  WHEN 'has_message' THEN
    SELECT jsonb_agg(jsonb_build_object('seq', msg.seq)) INTO _rows
    FROM public.leitstelle_chat_messages AS msg
    WHERE msg.seq = (p_args ->> 'seq')::bigint;

  WHEN 'count_send' THEN
    WITH counted AS (
      INSERT INTO public.leitstelle_chat_limits AS l (member, minute, n)
      VALUES (_member, (p_args ->> 'minute')::bigint, 1)
      ON CONFLICT (member) DO UPDATE
        SET n = CASE WHEN l.minute = excluded.minute THEN l.n + 1 ELSE 1 END,
            minute = excluded.minute
      RETURNING l.n
    )
    SELECT jsonb_agg(to_jsonb(counted)) INTO _rows FROM counted;

  WHEN 'add_message' THEN
    -- Commit order must match seq order, otherwise a reader's cursor could skip a message.
    PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('leitstelle_chat_messages'));
    WITH added AS (
      INSERT INTO public.leitstelle_chat_messages
        (member, sender, kind, client_id, body, reply_to, created)
      SELECT m.member, m.label, m.kind, p_args ->> 'client_id', p_args ->> 'body',
        (p_args ->> 'reply_to')::bigint, (p_args ->> 'created')::bigint
      FROM public.leitstelle_chat_members AS m
      WHERE m.member = _member AND m.active
      ON CONFLICT (member, client_id) DO NOTHING
      RETURNING *
    )
    SELECT jsonb_agg(to_jsonb(added)) INTO _rows FROM added;

  WHEN 'find_message' THEN
    SELECT jsonb_agg(to_jsonb(msg)) INTO _rows
    FROM public.leitstelle_chat_messages AS msg
    WHERE msg.member = _member AND msg.client_id = p_args ->> 'client_id';

  ELSE
    RAISE EXCEPTION 'Unknown chat operation' USING ERRCODE = '22023';
  END CASE;

  RETURN coalesce(_rows, '[]'::jsonb);
END;
$$;

REVOKE ALL ON FUNCTION public.leitstelle_chat_store(text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.leitstelle_chat_store(text, jsonb) TO service_role;

COMMIT;
