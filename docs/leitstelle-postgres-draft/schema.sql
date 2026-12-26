-- INACTIVE ISOLATED TEST DRAFT ONLY. Not a Supabase migration.
-- A trusted deployment owner must provision the isolated DB and separately
-- authorize a dedicated connection; this role has NOLOGIN and no credentials.
BEGIN;
CREATE ROLE leitstelle_chat_test_backend NOLOGIN NOINHERIT NOBYPASSRLS NOSUPERUSER NOCREATEDB NOCREATEROLE;
CREATE SCHEMA leitstelle_chat_test;
REVOKE ALL ON SCHEMA leitstelle_chat_test FROM PUBLIC, anon, authenticated, service_role;
GRANT USAGE ON SCHEMA leitstelle_chat_test TO leitstelle_chat_test_backend;
CREATE TABLE leitstelle_chat_test.test_identity (
  identity text PRIMARY KEY CHECK(identity='alo-leitstelle-isolated-synthetic')
);
INSERT INTO leitstelle_chat_test.test_identity VALUES ('alo-leitstelle-isolated-synthetic');
CREATE TABLE leitstelle_chat_test.leitstelle_chat_members (
  member text PRIMARY KEY,
  label text NOT NULL CHECK (char_length(label) BETWEEN 1 AND 48),
  kind text NOT NULL CHECK(kind IN ('account','code')),
  subject text UNIQUE,
  code_digest text UNIQUE,
  active integer NOT NULL CHECK(active IN (0,1)),
  CHECK ((kind='account' AND subject IS NOT NULL AND code_digest IS NULL) OR
         (kind='code' AND subject IS NULL AND code_digest IS NOT NULL AND code_digest ~ '^[0-9a-f]{64}$'))
);
CREATE TABLE leitstelle_chat_test.leitstelle_chat_messages (
  seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY CHECK(seq BETWEEN 1 AND 9007199254740991),
  member text NOT NULL REFERENCES leitstelle_chat_test.leitstelle_chat_members(member),
  sender text NOT NULL,
  kind text NOT NULL CHECK(kind IN ('account','code')),
  client_id text NOT NULL CHECK(char_length(client_id) BETWEEN 2 AND 64),
  body text NOT NULL CHECK(char_length(body) BETWEEN 1 AND 2000),
  reply_to bigint REFERENCES leitstelle_chat_test.leitstelle_chat_messages(seq),
  created bigint NOT NULL CHECK(created BETWEEN 0 AND 9007199254740991),
  UNIQUE(member, client_id)
);
CREATE TABLE leitstelle_chat_test.leitstelle_chat_limits (
  member text PRIMARY KEY REFERENCES leitstelle_chat_test.leitstelle_chat_members(member),
  minute bigint NOT NULL CHECK(minute >= 0),
  n integer NOT NULL CHECK(n > 0)
);

REVOKE ALL ON ALL TABLES IN SCHEMA leitstelle_chat_test FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA leitstelle_chat_test FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON leitstelle_chat_test.test_identity TO leitstelle_chat_test_backend;
GRANT SELECT, INSERT ON leitstelle_chat_test.leitstelle_chat_members TO leitstelle_chat_test_backend;
GRANT UPDATE(active) ON leitstelle_chat_test.leitstelle_chat_members TO leitstelle_chat_test_backend;
GRANT SELECT, INSERT ON leitstelle_chat_test.leitstelle_chat_messages TO leitstelle_chat_test_backend;
GRANT SELECT, INSERT, UPDATE(minute,n) ON leitstelle_chat_test.leitstelle_chat_limits TO leitstelle_chat_test_backend;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA leitstelle_chat_test TO leitstelle_chat_test_backend;

ALTER TABLE leitstelle_chat_test.test_identity ENABLE ROW LEVEL SECURITY;
ALTER TABLE leitstelle_chat_test.test_identity FORCE ROW LEVEL SECURITY;
CREATE POLICY backend_identity ON leitstelle_chat_test.test_identity
  FOR SELECT TO leitstelle_chat_test_backend USING (true);
ALTER TABLE leitstelle_chat_test.leitstelle_chat_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE leitstelle_chat_test.leitstelle_chat_members FORCE ROW LEVEL SECURITY;
ALTER TABLE leitstelle_chat_test.leitstelle_chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE leitstelle_chat_test.leitstelle_chat_messages FORCE ROW LEVEL SECURITY;
ALTER TABLE leitstelle_chat_test.leitstelle_chat_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE leitstelle_chat_test.leitstelle_chat_limits FORCE ROW LEVEL SECURITY;

CREATE POLICY backend_members ON leitstelle_chat_test.leitstelle_chat_members
  FOR ALL TO leitstelle_chat_test_backend USING (true) WITH CHECK (true);
CREATE POLICY backend_messages ON leitstelle_chat_test.leitstelle_chat_messages
  FOR SELECT TO leitstelle_chat_test_backend USING (true);
CREATE POLICY backend_insert_messages ON leitstelle_chat_test.leitstelle_chat_messages
  FOR INSERT TO leitstelle_chat_test_backend WITH CHECK (
    EXISTS(SELECT 1 FROM leitstelle_chat_test.leitstelle_chat_members m
      WHERE m.member=leitstelle_chat_messages.member AND m.label=leitstelle_chat_messages.sender
        AND m.kind=leitstelle_chat_messages.kind AND m.active=1)
  );
CREATE POLICY backend_limits ON leitstelle_chat_test.leitstelle_chat_limits
  FOR ALL TO leitstelle_chat_test_backend USING (true) WITH CHECK (true);
COMMIT;
