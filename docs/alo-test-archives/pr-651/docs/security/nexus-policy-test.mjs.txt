import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
const [a, b, c, d, group, room] = [1, 2, 3, 4, 5, 6].map(
  (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0"),
);
const sql = (x) => db.exec(x);
const query = async (x) => (await db.query(x)).rows;
await sql(`CREATE ROLE anon; CREATE ROLE authenticated;
CREATE SCHEMA auth; CREATE SCHEMA storage;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid$$;
CREATE FUNCTION storage.foldername(text) RETURNS text[] LANGUAGE sql IMMUTABLE AS $$SELECT (regexp_split_to_array($1, '/'))[1:2]$$;
CREATE TABLE public.profiles(id uuid PRIMARY KEY, display_name text, avatar_url text);
CREATE TABLE public.friendships(requester_id uuid, addressee_id uuid, status text);
CREATE TABLE public.rooms(id uuid PRIMARY KEY);
CREATE TABLE public.conversations(id uuid PRIMARY KEY, kind text);
CREATE TABLE public.conversation_members(conversation_id uuid, user_id uuid);
CREATE TABLE public.messages(id integer PRIMARY KEY, room_id uuid, conversation_id uuid, user_id uuid, content text, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE storage.objects(id integer PRIMARY KEY, bucket_id text, name text);
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
GRANT USAGE ON SCHEMA public,auth,storage TO authenticated,anon;
GRANT SELECT ON public.messages,storage.objects TO authenticated;
INSERT INTO public.profiles VALUES ('${a}','A','a'),('${b}','B','b'),('${c}','C','c');
INSERT INTO public.friendships VALUES ('${a}','${b}','accepted');
INSERT INTO public.conversations VALUES ('${d}','dm'),('${group}','group');
INSERT INTO public.conversation_members VALUES ('${d}','${a}'),('${d}','${b}'),('${group}','${a}'),('${group}','${c}');
INSERT INTO public.rooms VALUES ('${room}');
INSERT INTO public.messages(id,room_id,conversation_id,user_id,content) VALUES (1,NULL,'${d}','${b}','hallo privat'),(2,NULL,'${group}','${c}','hallo gruppe'),(3,'${room}',NULL,'${a}','hallo öffentlich');
INSERT INTO storage.objects VALUES (1,'chat-uploads','${b}/conv-${d}/one.png'),(2,'chat-uploads','${c}/conv-${group}/two.png'),(3,'chat-uploads','${a}/room-${room}/three.png'),(4,'chat-uploads','${a}/conv-bad/invalid.png'),(5,'other-bucket','${a}/room-${room}/other.png');`);
await sql(
  readFileSync(
    new URL("./nexus-fixture-helpers.sql", import.meta.url),
    "utf8",
  ),
);
await sql(
  readFileSync(
    new URL(
      "../../supabase/migrations/20261222110000_nexus_revoke_stale_chat_access.sql",
      import.meta.url,
    ),
    "utf8",
  ),
);
const user = async (id) => {
  await sql("RESET ROLE");
  await db.query("SELECT set_config('request.jwt.claim.sub', $1, false)", [id]);
  await sql("SET ROLE authenticated");
};
const ids = async (table) =>
  (await query("SELECT id FROM " + table + " ORDER BY id")).map((x) => x.id);
const search = async () =>
  (
    await query("SELECT id FROM public.search_messages('hallo') ORDER BY id")
  ).map((x) => x.id);
await user(a);
assert.deepEqual(await ids("public.messages"), [1, 2, 3]);
assert.deepEqual(await ids("storage.objects"), [1, 2, 3]);
assert.deepEqual(await search(), [1, 2, 3]);
await user(b);
assert.deepEqual(await ids("public.messages"), [1, 3]);
assert.deepEqual(await ids("storage.objects"), [1, 3]);
assert.deepEqual(await search(), [1, 3]);
await user(c);
assert.deepEqual(await ids("public.messages"), [2, 3]);
assert.deepEqual(await ids("storage.objects"), [2, 3]);
assert.deepEqual(await search(), [2, 3]);
await sql("RESET ROLE");
await sql("DELETE FROM public.friendships");
await user(a);
assert.deepEqual(await ids("public.messages"), [2, 3]);
assert.deepEqual(await ids("storage.objects"), [2, 3]);
assert.deepEqual(await search(), [2, 3]);
const names = await query(
  `SELECT user_id FROM public.get_chat_display_names(ARRAY['${b}'::uuid,'${c}'::uuid]) ORDER BY user_id`,
);
assert.deepEqual(names, [{ user_id: c }]);
await user(b);
assert.deepEqual(await ids("public.messages"), [3]);
assert.deepEqual(await ids("storage.objects"), [3]);
assert.deepEqual(await search(), [3]);
await sql("RESET ROLE");
await sql(
  `DELETE FROM public.conversation_members WHERE conversation_id='${group}' AND user_id='${c}'`,
);
await user(c);
assert.deepEqual(await ids("public.messages"), [3]);
assert.deepEqual(await ids("storage.objects"), [3]);
assert.deepEqual(await search(), [3]);
await sql("RESET ROLE");
await db.query("SELECT set_config('request.jwt.claim.sub', '', false)");
await sql("SET ROLE anon");
await assert.rejects(
  () => query("SELECT * FROM public.search_messages('hallo')"),
  /permission denied/,
);
console.log(
  "PASS: actual PostgreSQL WASM engine; friend, stranger, revoked DM, removed group member, public room, malformed attachment, unrelated bucket, search and anon rights. Test fixture only.",
);
await db.close();
