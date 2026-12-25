-- INACTIVE schema for isolated acceptance only. Never apply automatically to production.
CREATE TABLE leitstelle_chat_members (
  member TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('account','code')),
  subject TEXT UNIQUE,
  code_digest TEXT UNIQUE,
  active INTEGER NOT NULL CHECK(active IN (0,1))
);
CREATE TABLE leitstelle_chat_messages (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  member TEXT NOT NULL REFERENCES leitstelle_chat_members(member),
  sender TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('account','code')),
  client_id TEXT NOT NULL,
  body TEXT NOT NULL,
  reply_to INTEGER REFERENCES leitstelle_chat_messages(seq),
  created INTEGER NOT NULL,
  UNIQUE(member, client_id)
);
CREATE TABLE leitstelle_chat_limits (
  member TEXT PRIMARY KEY,
  minute INTEGER NOT NULL,
  n INTEGER NOT NULL
);
