import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import test from "node:test";
import {
  normalizeDartsDuelCode,
  parseDartsDuelCreated,
  parseDartsDuelRoom,
  toDartsDuelMatch,
} from "../src/lib/darts-duel";

const migration = (name: string) =>
  readFileSync(new URL(`../supabase/migrations/${name}.sql`, import.meta.url), "utf8");

import { readFileSync } from "node:fs";

function roomSnapshot(overrides: Record<string, unknown> = {}) {
  return {
    id: "20000000-0000-4000-8000-000000000001",
    status: "active",
    host_id: "10000000-0000-4000-8000-000000000001",
    guest_id: "10000000-0000-4000-8000-000000000002",
    host_remaining: 181,
    guest_remaining: 301,
    turn_user_id: "10000000-0000-4000-8000-000000000002",
    winner_id: null,
    host_visits: [120],
    guest_visits: [],
    last_visit: {
      user_id: "10000000-0000-4000-8000-000000000001",
      darts: [60, 60, 60],
      points: 180,
      before: 301,
      after: 181,
      bust: false,
    },
    version: 2,
    expires_at: "2026-12-30T00:00:00.000Z",
    ...overrides,
  };
}

test("Dart duel code and room parsing preserve each player's local perspective", () => {
  assert.equal(normalizeDartsDuelCode(" 12ab34cd "), "12AB34CD");
  assert.equal(normalizeDartsDuelCode("1234"), null);
  assert.equal(normalizeDartsDuelCode("12AB34CI"), null);

  const parsed = parseDartsDuelRoom(roomSnapshot());
  assert.ok(parsed);
  assert.equal(parsed.hostRemaining, 181);
  assert.equal(parsed.lastVisit?.userId, "10000000-0000-4000-8000-000000000001");
  assert.equal(parseDartsDuelRoom(roomSnapshot({ host_remaining: 301.5 })), null);
  assert.equal(parseDartsDuelRoom(roomSnapshot({ last_visit: { points: 181 } })), null);

  const host = toDartsDuelMatch(parsed, parsed.hostId);
  const guest = toDartsDuelMatch(parsed, parsed.guestId!);
  assert.ok(host && guest);
  assert.equal(host.playerRemaining, 181);
  assert.equal(host.aiRemaining, 301);
  assert.equal(host.turn, "ai");
  assert.equal(host.lastVisit?.side, "player");
  assert.equal(guest.playerRemaining, 301);
  assert.equal(guest.aiRemaining, 181);
  assert.equal(guest.turn, "player");
  assert.equal(guest.lastVisit?.side, "ai");
  assert.equal(toDartsDuelMatch(parsed, "10000000-0000-4000-8000-000000000003"), null);

  const created = parseDartsDuelCreated({
    status: "created",
    code: "1a2b3c4d",
    room: roomSnapshot(),
  });
  assert.equal(created?.code, "1A2B3C4D");
});

test("isolated PostgreSQL: Dart duel is admin-only, atomic, and server-authoritative", async () => {
  const db = new PGlite();
  const host = crypto.randomUUID();
  const guest = crypto.randomUUID();
  const outsiderAdmin = crypto.randomUUID();
  const member = crypto.randomUUID();
  const anonymous = crypto.randomUUID();
  const as = async (role: string, id = "", isAnonymous = false) => {
    await db.exec(
      `reset role; set app.subject='${id}'; set app.claims='${JSON.stringify({ sub: id, is_anonymous: isAnonymous })}'; set role ${role}`,
    );
  };
  const call = async (sql: string) => (await db.query<{ result: unknown }>(sql)).rows[0].result;
  const create = async () => {
    const result = (await call("select public.create_darts_duel_room() as result")) as Record<
      string,
      unknown
    >;
    const parsed = parseDartsDuelCreated(result);
    assert.ok(parsed);
    return parsed;
  };
  const inspect = async (id: string) => {
    await db.exec("reset role");
    return (
      await db.query<{
        status: string;
        host_id: string;
        guest_id: string | null;
        host_remaining: number;
        guest_remaining: number;
        turn_user_id: string;
        winner_id: string | null;
        host_visits: number[];
        version: number;
      }>(
        `select status, host_id, guest_id, host_remaining, guest_remaining, turn_user_id, winner_id, host_visits, version from public.darts_duel_rooms where id='${id}'`,
      )
    ).rows[0];
  };
  try {
    await db.exec(`
      create role authenticated; create role anon; create role service_role;
      create schema auth;
      grant usage on schema auth to authenticated, anon, service_role;
      create function auth.uid() returns uuid language sql as
        $$ select nullif(current_setting('app.subject', true), '')::uuid $$;
      create function auth.jwt() returns jsonb language sql as
        $$ select coalesce(nullif(current_setting('app.claims', true), '')::jsonb, '{}'::jsonb) $$;
      create table auth.users(id uuid primary key, is_anonymous boolean not null default false);
      insert into auth.users values
        ('${host}', false), ('${guest}', false), ('${outsiderAdmin}', false),
        ('${member}', false), ('${anonymous}', true);
      create table public.profiles(id uuid primary key references auth.users(id), display_name text);
      insert into public.profiles values
        ('${host}', 'Host'), ('${guest}', 'Guest'), ('${outsiderAdmin}', 'Other admin'),
        ('${member}', 'Member'), ('${anonymous}', 'Anonymous');
      grant execute on function auth.uid(), auth.jwt() to authenticated, anon, service_role;
    `);
    await db.exec(migration("20261101152000_global_admin_roles"));
    await db.exec(`insert into public.global_role_assignments(user_id, role_name, granted_by)
      values ('${host}', 'admin', '${host}'), ('${guest}', 'admin', '${host}'),
        ('${outsiderAdmin}', 'admin', '${host}')`);
    await db.exec(migration("20261229210000_darts_duel_lobbies"));

    await as("anon");
    await assert.rejects(call("select public.create_darts_duel_room() as result"), {
      code: "42501",
    });
    await as("authenticated", member);
    await assert.rejects(call("select public.create_darts_duel_room() as result"), {
      code: "42501",
    });
    await assert.rejects(
      db.exec(
        "insert into public.darts_duel_rooms(host_id, turn_user_id) values (auth.uid(), auth.uid())",
      ),
      { code: "42501" },
    );
    await as("authenticated", anonymous, true);
    await assert.rejects(call("select public.create_darts_duel_room() as result"), {
      code: "42501",
    });

    await as("authenticated", host);
    const first = await create();
    assert.match(first.code, /^[0-9A-F]{8}$/);
    assert.equal(first.room.status, "waiting");
    assert.equal(first.room.hostId, host);
    assert.equal(first.room.hostRemaining, 301);

    await as("authenticated", outsiderAdmin);
    const hiddenRoom = await db.query("select id from public.darts_duel_rooms where id=$1", [
      first.room.id,
    ]);
    assert.equal(hiddenRoom.rows.length, 0);
    await assert.rejects(call(`select public.get_darts_duel_room('${first.room.id}') as result`), {
      code: "42501",
    });

    await as("authenticated", guest);
    const joined = (
      await db.query<{ result: unknown }>("select public.join_darts_duel_room($1) as result", [
        first.code,
      ])
    ).rows[0].result as Record<string, unknown>;
    assert.equal(joined.status, "joined");
    const joinedRoom = parseDartsDuelRoom(joined.room);
    assert.ok(joinedRoom);
    assert.equal(joinedRoom.status, "active");
    assert.equal(joinedRoom.guestId, guest);
    assert.equal(joinedRoom.version, 1);
    const reused = (
      await db.query<{ result: unknown }>("select public.join_darts_duel_room($1) as result", [
        first.code,
      ])
    ).rows[0].result as Record<string, unknown>;
    assert.equal(reused.status, "unavailable");

    await assert.rejects(
      db.exec(`select public.submit_darts_duel_visit('${first.room.id}', 1, array[60,60,60])`),
      { code: "42501" },
    );
    await as("authenticated", host);
    await db.exec(`select public.submit_darts_duel_visit('${first.room.id}', 1, array[60,60,60])`);
    let current = await inspect(first.room.id);
    assert.equal(current.host_remaining, 121);
    assert.equal(current.turn_user_id, guest);
    assert.equal(current.version, 2);

    await as("authenticated", guest);
    await db.exec(`select public.submit_darts_duel_visit('${first.room.id}', 1, array[60,60,60])`);
    current = await inspect(first.room.id);
    assert.equal(current.guest_remaining, 301);
    assert.equal(current.turn_user_id, guest);
    assert.equal(current.version, 2);
    await db.exec(`select public.submit_darts_duel_visit('${first.room.id}', 2, array[60,60,60])`);
    current = await inspect(first.room.id);
    assert.equal(current.guest_remaining, 121);
    assert.equal(current.turn_user_id, host);

    await as("authenticated", host);
    await db.exec(`select public.submit_darts_duel_visit('${first.room.id}', 3, array[60,60,1])`);
    current = await inspect(first.room.id);
    assert.equal(current.status, "finished");
    assert.equal(current.winner_id, host);
    assert.equal(current.host_remaining, 0);
    await assert.rejects(
      db.exec(`select public.submit_darts_duel_visit('${first.room.id}', 4, array[60,60,0])`),
      { code: "22023" },
    );

    await as("authenticated", host);
    const bustRoom = await create();
    await as("authenticated", guest);
    const bustJoin = (
      await db.query<{ result: unknown }>("select public.join_darts_duel_room($1) as result", [
        bustRoom.code,
      ])
    ).rows[0].result as Record<string, unknown>;
    const activeBustRoom = parseDartsDuelRoom(bustJoin.room);
    assert.ok(activeBustRoom);
    await db.exec("reset role");
    await db.exec(
      `update public.darts_duel_rooms set host_remaining=100 where id='${activeBustRoom.id}'`,
    );
    await as("authenticated", host);
    await db.exec(
      `select public.submit_darts_duel_visit('${activeBustRoom.id}', 1, array[60,60,0])`,
    );
    current = await inspect(activeBustRoom.id);
    assert.equal(current.host_remaining, 100);
    assert.deepEqual(current.host_visits, [0]);
    assert.equal(current.turn_user_id, guest);

    await as("authenticated", host);
    const expiring = await create();
    await db.exec("reset role");
    await db.exec(
      `update public.darts_duel_rooms set created_at=now()-interval '16 minutes', expires_at=now()-interval '1 second' where id='${expiring.room.id}'`,
    );
    await as("authenticated", guest);
    const expired = (
      await db.query<{ result: unknown }>("select public.join_darts_duel_room($1) as result", [
        expiring.code,
      ])
    ).rows[0].result as Record<string, unknown>;
    assert.equal(expired.status, "unavailable");
    assert.equal((await inspect(expiring.room.id)).status, "expired");

    await as("authenticated", outsiderAdmin);
    for (let attempt = 0; attempt < 8; attempt++) {
      const result = (
        await db.query<{ result: unknown }>("select public.join_darts_duel_room($1) as result", [
          "AAAAAAAA",
        ])
      ).rows[0].result as Record<string, unknown>;
      assert.equal(result.status, "unavailable");
    }
    const rateLimited = (
      await db.query<{ result: unknown }>("select public.join_darts_duel_room($1) as result", [
        "AAAAAAAA",
      ])
    ).rows[0].result as Record<string, unknown>;
    assert.equal(rateLimited.status, "rate_limited");

    await as("authenticated", host);
    const leaving = await create();
    const left = (
      await db.query<{ result: unknown }>("select public.leave_darts_duel_room($1) as result", [
        leaving.room.id,
      ])
    ).rows[0].result;
    assert.equal(parseDartsDuelRoom(left)?.status, "cancelled");
  } finally {
    await db.close();
  }
});

test("isolated PostgreSQL: deleting either participant does not block account deletion", async () => {
  const db = new PGlite();
  const host = crypto.randomUUID();
  const guest = crypto.randomUUID();
  const otherHost = crypto.randomUUID();
  const otherGuest = crypto.randomUUID();
  try {
    await db.exec(`
      create role authenticated; create role anon; create role service_role;
      create schema auth;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
      create function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;
      create function public.has_global_role(text) returns bool language sql stable as $$ select true $$;
    `);
    await db.exec(migration("20261229210000_darts_duel_lobbies"));
    await db.exec(`
      insert into auth.users(id) values ('${host}'), ('${guest}'), ('${otherHost}'), ('${otherGuest}');
      insert into public.darts_duel_rooms(host_id, guest_id, turn_user_id, status, winner_id)
      values ('${host}', '${guest}', '${guest}', 'active', null),
        ('${host}', '${guest}', '${host}', 'finished', '${guest}'),
        ('${otherHost}', '${otherGuest}', '${otherHost}', 'active', null);
    `);
    await db.query("delete from auth.users where id=$1", [guest]);
    assert.equal((await db.query("select id from auth.users where id=$1", [guest])).rows.length, 0);
    const remaining = await db.query<{ host_id: string; guest_id: string }>(
      "select host_id, guest_id from public.darts_duel_rooms",
    );
    assert.deepEqual(remaining.rows, [{ host_id: otherHost, guest_id: otherGuest }]);
    await db.query("delete from auth.users where id=$1", [otherHost]);
    assert.equal((await db.query("select id from public.darts_duel_rooms")).rows.length, 0);
    assert.equal(
      (await db.query("select id from auth.users where id=$1", [otherGuest])).rows.length,
      1,
    );
  } finally {
    await db.close();
  }
});
