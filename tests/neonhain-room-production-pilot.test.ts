import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { neonhainRoomSchema } from "../src/lib/neonhain-room-api";
import { neonhainSnapshotSchema } from "../src/lib/neonhain-room-protocol";
import { neonhainProductionAllowed } from "../src/lib/neonhain-room-preview";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const pose = { x: 4, z: 7, heading: 0.1, mode: "car", sequence: 20 };

test("production pilot requires an explicit flag and the exact selected standalone project", () => {
  const clean = {
    projectId: "brbysefwzeokuelybkro",
    url: "https://brbysefwzeokuelybkro.supabase.co",
  };
  assert.equal(neonhainProductionAllowed(clean, undefined, true), false);
  assert.equal(neonhainProductionAllowed(clean, "false", true), false);
  assert.equal(neonhainProductionAllowed(clean, "true", false), false);
  assert.equal(neonhainProductionAllowed(clean, "true", true), true);
  assert.equal(
    neonhainProductionAllowed({ ...clean, url: "http://localhost:54321" }, "true", true),
    false,
  );
  assert.equal(
    neonhainProductionAllowed({ ...clean, url: clean.url + "/?x=1" }, "true", true),
    false,
  );
  assert.equal(
    neonhainProductionAllowed({ ...clean, projectId: "dbnlybjlswuvxrccgqah" }, "true", true),
    false,
  );
  assert.equal(
    neonhainProductionAllowed({ ...clean, url: "https://example.invalid" }, "true", true),
    false,
  );
});

test("production SQL pilot is default off, permits two isolated accounts, and enforces expiry, quota and rollback", async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon nologin;
      create role authenticated nologin;
      create role service_role nologin;
      create schema auth;
      grant usage on schema auth to anon, authenticated;
      create table auth.users(id uuid primary key);
      create table public.user_blocks(blocker_id uuid, blocked_id uuid, primary key(blocker_id,blocked_id));
      create function public.alo_blocked(a uuid,b uuid) returns boolean language sql stable security definer
        set search_path=pg_catalog,public as $blocked$
          select exists(select 1 from public.user_blocks where (blocker_id=a and blocked_id=b) or (blocker_id=b and blocked_id=a)) $blocked$;
      revoke all on function public.alo_blocked(uuid,uuid) from public,anon,authenticated,service_role;
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('app.uid',true),'')::uuid
      $$;
      create function auth.jwt() returns jsonb language sql stable as $$
        select coalesce(nullif(current_setting('app.jwt',true),'')::jsonb,'{}'::jsonb)
      $$;
    `);
    await db.exec(
      await readFile(
        new URL("../staging/neonhain-room-v2-production-pilot.sql", import.meta.url),
        "utf8",
      ),
    );
    for (let n = 1; n <= 3; n++) await db.query("insert into auth.users values($1)", [id(n)]);

    async function act(n: number, body: Record<string, unknown>, direct = false, guest = false) {
      return db.transaction(async (tx) => {
        await tx.exec("set local role authenticated;");
        await tx.query("select set_config('app.uid',$1,true),set_config('app.jwt',$2,true)", [
          id(n),
          JSON.stringify({ is_anonymous: guest }),
        ]);
        return (
          await tx.query<{ result: unknown }>(
            direct
              ? "select neonhain_room_private_v2.run($1::jsonb) as result"
              : "select public.neonhain_room_v2($1::jsonb) as result",
            [JSON.stringify({ expected_owner: id(n), ...body })],
          )
        ).rows[0].result;
      });
    }
    const config = async () =>
      (
        await db.query<{ enabled: boolean; sync_budget_left: number; generation: string }>(
          "select enabled,sync_budget_left,generation from neonhain_room_private_v2.pilot_config",
        )
      ).rows[0];
    const roomCount = async () =>
      (
        await db.query<{ count: number }>(
          "select count(*)::int as count from neonhain_room_private_v2.rooms",
        )
      ).rows[0].count;
    const advanceGate = async (n: number) => {
      // Only deterministic positive/negative fixture steps. The actual
      // two-browser pilot proof uses real 500 ms cadence and no clock updates.
      await db.query(
        "update neonhain_room_private_v2.sync_gate set next_at=clock_timestamp()-interval '1 second' where user_id=$1",
        [id(n)],
      );
    };
    const activate = async (budget = 4000) => {
      await db.query(
        "update neonhain_room_private_v2.pilot_config set enabled=true,activated_at=clock_timestamp(),enabled_until=clock_timestamp()+interval '14 minutes',sync_budget_left=$1",
        [budget],
      );
    };

    const serviceAccess = await db.query<{ allowed: boolean }>(
      "select has_function_privilege('service_role','public.neonhain_room_v2(jsonb)','EXECUTE') as allowed",
    );
    assert.equal(serviceAccess.rows[0].allowed, false);
    assert.equal((await config()).enabled, false);
    assert.equal((await config()).sync_budget_left, 0);
    assert.equal(await act(1, { action: "status" }), false);
    assert.equal(await act(1, { action: "create" }, true), null);
    assert.equal(await roomCount(), 0);
    assert.equal(
      (
        await db.query<{ count: number }>(
          "select count(*)::int as count from neonhain_room_private_v2.pilot_members",
        )
      ).rows[0].count,
      0,
    );
    await assert.rejects(
      () =>
        db.transaction(async (tx) => {
          await tx.exec(
            "set local role authenticated; select * from neonhain_room_private_v2.pilot_members;",
          );
        }),
      /permission denied/,
    );
    await assert.rejects(
      () =>
        db.transaction(async (tx) => {
          await tx.exec(
            "set local role authenticated; update neonhain_room_private_v2.pilot_config set enabled=true;",
          );
        }),
      /permission denied/,
    );
    await assert.rejects(
      () =>
        db.transaction(async (tx) => {
          await tx.exec("set local role anon; select public.neonhain_room_v2('{}');");
        }),
      /permission denied/,
    );
    await db.query("insert into neonhain_room_private_v2.pilot_members values(1,$1),(2,$2)", [
      id(1),
      id(2),
    ]);
    await assert.rejects(
      () => db.query("insert into neonhain_room_private_v2.pilot_members values(3,$1)", [id(3)]),
      /check constraint/,
    );
    await assert.rejects(
      () =>
        db.exec(
          "update neonhain_room_private_v2.pilot_config set enabled=true,activated_at=clock_timestamp(),enabled_until=clock_timestamp()+interval '16 minutes',sync_budget_left=9",
        ),
      /check constraint/,
    );
    assert.equal(await act(1, { action: "status" }), false);
    const previous = await config();
    await activate(8);
    assert.notEqual((await config()).generation, previous.generation);
    assert.equal(await act(1, { action: "status" }), true);
    assert.equal(await act(2, { action: "status" }), true);
    assert.deepEqual(await act(1, { action: "status" }, true), { retry_after_ms: 500 });
    assert.equal(await act(3, { action: "status" }, true), false);
    assert.equal(await act(3, { action: "create" }, true), null);
    await assert.rejects(() => act(1, { action: "create" }, false, true), /Sign-in required/);

    const host = neonhainRoomSchema.parse(await act(1, { action: "create" }));
    assert.equal(await act(2, { action: "create" }, true), null);
    assert.equal(await roomCount(), 1);
    await db.query("insert into public.user_blocks values($1,$2)", [id(2), id(1)]);
    assert.equal(await act(2, { action: "join", code: host.code }), null);
    await db.query("delete from public.user_blocks where blocker_id=$1 and blocked_id=$2", [
      id(2),
      id(1),
    ]);
    const guest = neonhainRoomSchema.parse(await act(2, { action: "join", code: host.code }));
    assert.equal(guest.id, host.id);
    assert.equal(guest.slot, 2);
    assert.equal(guest.code, undefined);
    const hard = async () =>
      (
        await db.query(
          "select r.hard_expires_at,r.expires_at,c.enabled_until,(r.hard_expires_at<=c.enabled_until) as bounded from neonhain_room_private_v2.rooms r cross join neonhain_room_private_v2.pilot_config c where r.id=$1",
          [host.id],
        )
      ).rows[0];
    const originalExpiry = await hard();
    assert.equal(originalExpiry.bounded, true);

    const hostOp = { action: "sync", room: host.id, lease: host.lease, pose };
    const guestOp = {
      action: "sync",
      room: guest.id,
      lease: guest.lease,
      pose: { ...pose, mode: "foot", x: 22 },
    };
    assert.deepEqual(neonhainSnapshotSchema.parse(await act(1, hostOp)).peers, []);
    const seen = neonhainSnapshotSchema.parse(await act(2, guestOp));
    assert.equal(seen.peers[0].mode, "car");
    assert.equal((await config()).sync_budget_left, 6);
    await db.query(
      "update neonhain_room_private_v2.sync_gate set next_at=clock_timestamp()+interval '10 seconds' where user_id=$1",
      [id(1)],
    );
    assert.deepEqual(await act(1, hostOp), { retry_after_ms: 500 });
    assert.deepEqual(await act(1, hostOp, true), { retry_after_ms: 500 });
    assert.equal((await config()).sync_budget_left, 6);
    await advanceGate(1);
    const seenByHost = neonhainSnapshotSchema.parse(await act(1, hostOp));
    assert.equal(seenByHost.peers[0].mode, "foot");
    assert.equal((await config()).sync_budget_left, 5);
    assert.deepEqual(await hard(), originalExpiry);

    // Direct RPCs cannot bypass the production pilot's total budget or kill switch.
    await db.exec("update neonhain_room_private_v2.pilot_config set sync_budget_left=0");
    assert.equal(await act(1, hostOp, true), null);
    assert.equal(await act(2, { action: "status" }), false);
    const generation = (await config()).generation;
    await db.exec("update neonhain_room_private_v2.pilot_config set enabled=false");
    assert.equal(await act(1, hostOp), null);
    assert.equal(await act(2, guestOp, true), null);
    await activate();
    assert.notEqual((await config()).generation, generation);
    await advanceGate(1);
    assert.equal(await act(1, hostOp, true), null);
    const renewed = neonhainRoomSchema.parse(await act(1, { action: "create" }));
    assert.notEqual(renewed.id, host.id);
    assert.equal(await roomCount(), 1);
    await db.query("delete from neonhain_room_private_v2.pilot_members where user_id=$1", [id(2)]);
    assert.equal((await config()).enabled, false);
    assert.equal((await config()).sync_budget_left, 0);
    assert.equal(await act(1, { action: "status" }), false);
    assert.equal(await act(1, { action: "create" }, true), null);
    await db.query("insert into neonhain_room_private_v2.pilot_members values(2,$1)", [id(2)]);
    await db.exec(
      "update neonhain_room_private_v2.pilot_config set enabled=true,sync_budget_left=4000,activated_at=clock_timestamp()-interval '15 minutes',enabled_until=clock_timestamp()-interval '1 second'",
    );
    assert.equal(await act(1, { action: "status" }), false);
    assert.equal(await act(2, { action: "create" }, true), null);
  } finally {
    await db.close();
  }
});
