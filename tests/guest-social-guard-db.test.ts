import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const tables = [
  "rooms",
  "messages",
  "conversations",
  "conversation_members",
  "message_reactions",
  "message_reads",
  "room_mutes",
  "alo_room_tools",
  "alo_room_votes",
  "clubs",
  "club_members",
  "club_posts",
  "friendships",
  "friend_app_shares",
  "friend_statuses",
  "friend_minigame_rounds",
  "calls",
  "call_signals",
  "battle_queue",
  "battles",
  "battle_reps",
  "darts_duel_rooms",
];
const migration = new URL(
  "../supabase/migrations/20261231190521_alo_guest_social_guard.sql",
  import.meta.url,
);

const fixture = `
  create role anon;
  create role authenticated;
  create schema auth;
  create schema storage;
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('app.uid', true), '')::uuid
  $$;
  create function auth.jwt() returns jsonb language sql stable as $$
    select coalesce(nullif(current_setting('app.jwt', true), '')::jsonb, '{}')
  $$;
  create function public.is_registered_user() returns boolean language sql stable as $$
    select auth.uid() is not null and coalesce((auth.jwt()->>'is_anonymous')::boolean,false)=false
  $$;
  grant usage on schema auth,storage to anon,authenticated;
  grant execute on function auth.uid(),auth.jwt(),public.is_registered_user() to anon,authenticated;
  create function storage.foldername(text) returns text[] language sql immutable as $$
    select string_to_array($1,'/')
  $$;
  create table storage.objects(id integer, bucket_id text, name text);
  create table public.workouts(id integer, user_id uuid);
  create table public.profiles(id uuid primary key, display_name text, avatar_url text);
  create table public.rooms(id uuid primary key);
  create table public.messages(id integer, user_id uuid, room_id uuid, conversation_id uuid);
  create table public.conversation_members(id integer, user_id uuid, conversation_id uuid);
  create table public.clubs(id uuid primary key, name text, color text, weekly_goal integer,
    is_private boolean, owner_id uuid, code text);
  create table public.club_members(id integer, club_id uuid, user_id uuid, role text,
    unique(club_id,user_id));
  create table public.daily_stats(user_id uuid,day date,total_reps integer);
  create table public.battles(id uuid, host_id uuid, guest_id uuid, status text, is_bot boolean,
    started_at timestamptz, ends_at timestamptz, duration_s integer, mode text, target_reps integer,
    winner_id uuid, host_count integer, guest_count integer);
  create table public.battle_reps(id integer, battle_id uuid,user_id uuid,count integer,created_at timestamptz);
  create function public.are_friends(uuid,uuid) returns boolean language sql stable as $$ select false $$;
  create function public.is_club_member(uuid,uuid) returns boolean language sql stable as $$ select false $$;
  create function public.alo_blocked(uuid,uuid) returns boolean language sql stable as $$ select false $$;
`;

test("guest guard blocks existing chat records, uploads and definer RPCs without affecting regular or personal access", async () => {
  const db = new PGlite();
  const member = "00000000-0000-4000-8000-000000000001";
  const guest = "00000000-0000-4000-8000-000000000002";
  const room = "00000000-0000-4000-8000-000000000003";
  try {
    await db.exec(fixture);
    for (const table of tables) {
      await db.exec(
        `create table if not exists public.${table}(id integer); alter table public.${table} enable row level security; grant select,insert,update,delete on public.${table} to authenticated; create policy fixture_access on public.${table} for all to authenticated using (true) with check (true);`,
      );
    }
    await db.exec(`
      insert into public.rooms values ('${room}');
      insert into public.messages(id,user_id,room_id) values (1,'${member}','${room}');
      insert into public.profiles values ('${member}','Test member',null);
      insert into public.clubs values ('${room}','Test club','#000',0,false,'${member}','ONLYTEST');
      insert into storage.objects values (1,'chat-uploads','a/room-${room}/sample.png'), (2,'own','sample.png');
      alter table storage.objects enable row level security;
      grant select,insert on storage.objects to authenticated;
      create policy fixture_storage on storage.objects for all to authenticated using (true) with check (true);
      alter table public.workouts enable row level security;
      grant select,insert on public.workouts to authenticated;
      create policy workout_own on public.workouts for all to authenticated using (user_id=auth.uid()) with check(user_id=auth.uid());
      insert into public.workouts values (1,'${guest}');
    `);
    const originalFns = [
      "CREATE OR REPLACE FUNCTION public.battle_action(p_id uuid, p_action text)\n RETURNS jsonb\n LANGUAGE plpgsql\n SECURITY DEFINER\n SET search_path TO ''\nAS $function$\nDECLARE\n  u uuid := auth.uid();\n  b public.battles%ROWTYPE;\n  t timestamptz;\n  h integer;\n  g integer;\n  bot integer;\nBEGIN\n  SELECT * INTO b FROM public.battles WHERE id=p_id AND (host_id=u OR guest_id=u) FOR UPDATE;\n  IF NOT FOUND THEN RAISE EXCEPTION 'Battle unavailable' USING ERRCODE='42501'; END IF;\n  t := clock_timestamp();\n  IF p_action='start' THEN\n    IF u<>b.host_id OR b.status<>'waiting' OR (NOT b.is_bot AND b.guest_id IS NULL)\n      OR b.guest_id=b.host_id THEN RAISE EXCEPTION 'Cannot start'; END IF;\n    UPDATE public.battles SET status='active', started_at=t,\n      ends_at=t+make_interval(secs=>b.duration_s) WHERE id=p_id;\n    RETURN '{}'::jsonb;\n  END IF;\n  IF p_action='finish' AND b.status='finished' THEN\n    RETURN jsonb_build_object('winner_id',b.winner_id,'host_count',b.host_count,'guest_count',b.guest_count);\n  END IF;\n  IF b.status<>'active' OR b.started_at IS NULL OR (NOT b.is_bot AND b.guest_id IS NULL)\n    THEN RAISE EXCEPTION 'Inactive battle'; END IF;\n  b.ends_at := coalesce(b.ends_at,b.started_at+make_interval(secs=>b.duration_s));\n  IF p_action='tap' THEN\n    IF t < b.started_at OR t >= b.ends_at OR EXISTS (\n      SELECT FROM public.battle_reps WHERE battle_id=p_id AND user_id=u\n        AND created_at > t-interval '250 milliseconds'\n    ) THEN RAISE EXCEPTION 'Invalid tap'; END IF;\n    INSERT INTO public.battle_reps(battle_id,user_id,count,created_at) VALUES(p_id,u,1,t);\n  ELSIF p_action IS DISTINCT FROM 'finish' THEN RAISE EXCEPTION 'Unknown action';\n  END IF;\n  SELECT count(*) FILTER (WHERE user_id=b.host_id), count(*) FILTER (WHERE user_id=b.guest_id)\n    INTO h,g FROM public.battle_reps WHERE battle_id=p_id\n      AND created_at>=b.started_at AND created_at<b.ends_at;\n  IF b.is_bot THEN\n    bot := greatest(0,floor((extract(epoch FROM least(t,b.ends_at)-b.started_at)-3.2)/1.65));\n    g := bot;\n  END IF;\n  IF b.mode='first_to' AND b.target_reps>0 AND greatest(h,g)>=b.target_reps THEN\n    IF b.is_bot AND g>=b.target_reps THEN\n      g := b.target_reps;\n      h := least(h,g-1);\n    END IF;\n  ELSIF t<b.ends_at THEN\n    IF p_action='tap' THEN RETURN jsonb_build_object('host_count',h,'guest_count',g); END IF;\n    RAISE EXCEPTION 'Battle still running';\n  END IF;\n  UPDATE public.battles SET status='finished',host_count=h,guest_count=g,\n    winner_id=CASE WHEN h>g THEN b.host_id WHEN g>h THEN b.guest_id END\n    WHERE id=p_id RETURNING * INTO b;\n  RETURN jsonb_build_object('winner_id',b.winner_id,'host_count',h,'guest_count',g);\nEND $function$\n",
      "CREATE OR REPLACE FUNCTION public.can_read_chat_upload(p_name text)\n RETURNS boolean\n LANGUAGE plpgsql\n STABLE SECURITY DEFINER\n SET search_path TO 'pg_catalog', 'public'\nAS $function$\nDECLARE\n  folder_scope text := (storage.foldername(p_name))[2];\n  target uuid;\nBEGIN\n  IF auth.uid() IS NULL OR folder_scope IS NULL THEN\n    RETURN false;\n  END IF;\n  IF folder_scope !~ '^(conv|room)-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN\n    RETURN false;\n  END IF;\n  target := pg_catalog.substr(folder_scope, pg_catalog.strpos(folder_scope, '-') + 1)::uuid;\n  IF pg_catalog.left(folder_scope, 5) = 'conv-' THEN\n    RETURN EXISTS (\n      SELECT 1 FROM public.conversation_members m\n      WHERE m.conversation_id = target AND m.user_id = auth.uid()\n    );\n  END IF;\n  RETURN EXISTS (SELECT 1 FROM public.rooms r WHERE r.id = target);\nEND;\n$function$\n",
      "CREATE OR REPLACE FUNCTION public.club_league()\n RETURNS TABLE(club_id uuid, name text, color text, members integer, week_reps integer, weekly_goal integer)\n LANGUAGE sql\n STABLE SECURITY DEFINER\n SET search_path TO 'public'\nAS $function$\n  SELECT c.id, c.name, c.color, COUNT(DISTINCT m.user_id)::int, COALESCE(SUM(d.total_reps), 0)::int, c.weekly_goal\n  FROM public.clubs c\n  LEFT JOIN public.club_members m ON m.club_id = c.id\n  LEFT JOIN public.daily_stats d ON d.user_id = m.user_id AND d.day >= date_trunc('week', CURRENT_DATE)::date\n  WHERE NOT c.is_private OR public.is_club_member(c.id, auth.uid())\n  GROUP BY c.id ORDER BY 5 DESC LIMIT 50;\n$function$\n",
      "CREATE OR REPLACE FUNCTION public.get_chat_display_names(p_user_ids uuid[])\n RETURNS TABLE(user_id uuid, display_name text, avatar_url text)\n LANGUAGE sql\n STABLE SECURITY DEFINER\n SET search_path TO 'pg_catalog', 'public'\nAS $function$\n  SELECT p.id, COALESCE(NULLIF(pg_catalog.btrim(p.display_name), ''), 'Mitglied'), p.avatar_url\n  FROM public.profiles p\n  WHERE p.id = ANY (p_user_ids[1:100])\n    AND auth.uid() IS NOT NULL\n    AND (\n      p.id = auth.uid()\n      OR public.are_friends(auth.uid(), p.id)\n      OR EXISTS (\n        SELECT 1\n        FROM public.conversation_members a\n        JOIN public.conversation_members b ON b.conversation_id = a.conversation_id\n        WHERE a.user_id = auth.uid() AND b.user_id = p.id\n      )\n      OR EXISTS (SELECT 1 FROM public.messages m WHERE m.user_id = p.id AND m.room_id IS NOT NULL)\n    )\n$function$\n",
      "CREATE OR REPLACE FUNCTION public.join_club_by_code(_code text)\n RETURNS uuid\n LANGUAGE plpgsql\n SECURITY DEFINER\n SET search_path TO 'public'\nAS $function$\nDECLARE _club public.clubs%ROWTYPE; _count integer;\nBEGIN\n  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Nicht angemeldet'; END IF;\n  SELECT * INTO _club FROM public.clubs WHERE code = upper(trim(_code)) AND NOT is_private;\n  IF NOT FOUND OR public.alo_blocked(auth.uid(), _club.owner_id) THEN RAISE EXCEPTION 'Club nicht gefunden'; END IF;\n  SELECT COUNT(*) INTO _count FROM public.club_members WHERE club_id = _club.id;\n  IF _count >= 30 THEN RAISE EXCEPTION 'Club ist voll'; END IF;\n  INSERT INTO public.club_members (club_id, user_id, role) VALUES (_club.id, auth.uid(), 'member')\n  ON CONFLICT (club_id, user_id) DO NOTHING;\n  RETURN _club.id;\nEND $function$\n",
    ];
    await db.exec(originalFns.map((fn) => fn + ";").join("\n"));
    await db.exec(await readFile(migration, "utf8"));
    const as = (uid: string, anonymous: boolean) =>
      db.exec(
        `reset role; set role authenticated; select set_config('app.uid','${uid}',false); select set_config('app.jwt','{"is_anonymous":${anonymous}}',false);`,
      );
    const count = async (sql: string) => Number((await db.query<{ n: number }>(sql)).rows[0].n);
    await as(guest, true);
    assert.equal(await count("select count(*) as n from public.messages"), 0);
    assert.equal(await count("select count(*) as n from public.rooms"), 0);
    assert.equal(
      await count("select count(*) as n from storage.objects where bucket_id='chat-uploads'"),
      0,
    );
    assert.equal(await count("select count(*) as n from storage.objects where bucket_id='own'"), 1);
    assert.equal(
      await count(
        `select count(*) as n from public.get_chat_display_names(array['${member}'::uuid])`,
      ),
      0,
    );
    assert.equal(await count("select count(*) as n from public.club_league()"), 0);
    assert.deepEqual(
      (await db.query(`select public.can_read_chat_upload('a/room-${room}/sample.png') as allowed`))
        .rows,
      [{ allowed: false }],
    );
    await assert.rejects(
      db.exec("select public.join_club_by_code('ONLYTEST')"),
      /registered_account_required/,
    );
    await assert.rejects(
      db.exec(`select public.battle_action('${room}','tap')`),
      /registered_account_required/,
    );
    await assert.rejects(
      db.exec(`insert into public.messages(id,user_id,room_id) values(2,'${guest}','${room}')`),
    );
    assert.equal(await count("select count(*) as n from public.workouts"), 1);
    await db.exec(`insert into public.workouts values (2,'${guest}')`);
    await as(member, false);
    assert.equal(await count("select count(*) as n from public.messages"), 1);
    assert.equal(await count("select count(*) as n from public.rooms"), 1);
    assert.equal(
      await count("select count(*) as n from storage.objects where bucket_id='chat-uploads'"),
      1,
    );
    assert.equal(
      await count(
        `select count(*) as n from public.get_chat_display_names(array['${member}'::uuid])`,
      ),
      1,
    );
    assert.equal(await count("select count(*) as n from public.club_league()"), 1);
    assert.deepEqual(
      (await db.query(`select public.can_read_chat_upload('a/room-${room}/sample.png') as allowed`))
        .rows,
      [{ allowed: true }],
    );
    assert.equal(await count("select count(*) as n from public.workouts"), 0);
    await db.exec("reset role; set role anon");
    assert.deepEqual((await db.query("select public.alo_guest_access_ready() as ready")).rows, [
      { ready: true },
    ]);
    await db.exec("reset role");
    assert.equal(
      await count(
        "select count(*) as n from pg_policies where policyname='alo_registered_social_guard' and permissive='RESTRICTIVE'",
      ),
      tables.length,
    );
  } finally {
    await db.close();
  }
});
