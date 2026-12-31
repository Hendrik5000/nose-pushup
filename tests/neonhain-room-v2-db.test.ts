import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import {
  createNeonhainRoomApi,
  NeonhainRoomUnavailable,
  neonhainRoomSchema,
} from "../src/lib/neonhain-room-api";
import { neonhainSnapshotSchema, type NeonhainPose } from "../src/lib/neonhain-room-protocol";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const pose: NeonhainPose = { x: 4, z: 7, heading: 0.1, mode: "car", sequence: 20 };

test("two actual SQL clients exchange poses while membership is isolated", async () => {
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
      await readFile(new URL("../staging/neonhain-room-v2.sql", import.meta.url), "utf8"),
    );
    for (let n = 1; n <= 8; n++) await db.query("insert into auth.users values($1)", [id(n)]);

    async function act(
      n: number,
      body: Record<string, unknown>,
      anonymous = false,
      syntheticAdvance = true,
      direct = false,
    ) {
      // Only deterministic fixture setup advances the gate. The explicit direct-RPC
      // throttle tests below disable this, and no production clock is modified.
      if (body.action === "sync" && syntheticAdvance)
        await db.query(
          "update neonhain_room_private_v2.sync_gate set next_at=clock_timestamp()-interval '1 second' where user_id=$1",
          [id(n)],
        );
      return db.transaction(async (tx) => {
        await tx.exec("set local role authenticated;");
        await tx.query("select set_config('app.uid',$1,true),set_config('app.jwt',$2,true)", [
          id(n),
          JSON.stringify({ is_anonymous: anonymous }),
        ]);
        const result = await tx.query<{ result: unknown }>(
          direct
            ? "select neonhain_room_private_v2.run($1::jsonb) as result"
            : "select public.neonhain_room_v2($1::jsonb) as result",
          [JSON.stringify({ expected_owner: id(n), ...body })],
        );
        return result.rows[0].result;
      });
    }

    await assert.rejects(
      () =>
        db.transaction(async (tx) => {
          await tx.exec("set local role anon; select public.neonhain_room_v2('{}');");
        }),
      /permission denied/,
    );
    await assert.rejects(() => act(8, { action: "create" }, true), /Sign-in required/);
    await assert.rejects(
      () =>
        db.transaction(async (tx) => {
          await tx.exec(
            "set local role authenticated; select * from neonhain_room_private_v2.members;",
          );
        }),
      /permission denied/,
    );
    await assert.rejects(
      () =>
        db.transaction(async (tx) => {
          await tx.exec(
            "set local role authenticated; select * from neonhain_room_private_v2.sync_gate;",
          );
        }),
      /permission denied/,
    );
    const serviceAccess = await db.query<{ allowed: boolean }>(
      "select has_function_privilege('service_role','public.neonhain_room_v2(jsonb)','EXECUTE') as allowed",
    );
    assert.equal(serviceAccess.rows[0].allowed, false);
    assert.equal(await act(1, { action: "create", expected_owner: id(2) }), null);
    assert.equal(await act(1, { action: "create", score: 9 }), null);

    const a = createNeonhainRoomApi(
      (op) => act(1, op),
      id(1),
      () => true,
    );
    const b = createNeonhainRoomApi(
      (op) => act(2, op),
      id(2),
      () => true,
    );
    const host = await a.create();
    assert.match(host.code!, /^[A-HJ-NP-Z2-9]{8}$/);
    await db.query("insert into public.user_blocks values($1,$2)", [id(2), id(1)]);
    assert.equal(await act(2, { action: "join", code: host.code }), null);
    await db.query("delete from public.user_blocks where blocker_id=$1 and blocked_id=$2", [
      id(2),
      id(1),
    ]);
    const guest = await b.join(host.code!);
    assert.equal(guest.id, host.id);
    assert.equal(host.slot, 1);
    assert.equal(guest.slot, 2);
    assert.equal(guest.code, undefined);
    assert.notEqual(guest.lease, host.lease);

    assert.deepEqual(
      (await a.sync(host, { ...pose, x: 4.123456, z: 7.987654, heading: Math.PI })).peers,
      [],
    );
    const roomState = async () =>
      (
        await db.query(
          "select r.version,r.expires_at,m.heartbeat,m.last_pose_at,m.pose from neonhain_room_private_v2.rooms r join neonhain_room_private_v2.members m on r.id=m.room_id where m.user_id=$1",
          [id(1)],
        )
      ).rows[0];
    const beforeThrottle = await roomState();
    const directSync = {
      action: "sync",
      room: host.id,
      lease: host.lease,
      pose: { ...pose, x: 90 },
    };
    // Exercise both public and private RPCs without relying on the browser limit.
    // Pin the fixture's next admission ahead so wall-clock scheduling cannot make
    // this negative test flaky, then assert no actual room/pose write occurred.
    await db.query(
      "update neonhain_room_private_v2.sync_gate set next_at=clock_timestamp()+interval '10 seconds' where user_id=$1",
      [id(1)],
    );
    assert.deepEqual(await act(1, directSync, false, false), { retry_after_ms: 500 });
    assert.deepEqual(await act(1, directSync, false, false, true), { retry_after_ms: 500 });
    assert.deepEqual(await roomState(), beforeThrottle);
    const seenByB = await b.sync(guest, { ...pose, x: 22, mode: "foot" });
    assert.equal(seenByB.peers[0].slot, 1);
    assert.equal(seenByB.peers[0].x, 4.123);
    assert.equal(seenByB.peers[0].z, 7.988);
    assert.equal(seenByB.peers[0].heading, Math.PI);
    assert.equal(seenByB.peers[0].mode, "car");
    assert.notEqual(seenByB.peers[0].sequence, pose.sequence);
    const seenByA = await a.sync(host);
    assert.equal(seenByA.peers[0].x, 22);
    assert.equal(seenByA.peers[0].mode, "foot");
    assert.equal(seenByA.peers[0].slot, 2);
    assert.deepEqual(Object.keys(seenByA.peers[0]).sort(), [
      "heading",
      "mode",
      "sequence",
      "slot",
      "x",
      "z",
    ]);

    const sync = { action: "sync", room: host.id, lease: guest.lease };
    assert.equal(await act(3, sync), null);
    assert.equal(await act(2, { ...sync, expected_owner: id(1) }), null);
    assert.equal(await act(2, { ...sync, pose: { ...pose, x: 1501 } }), null);
    assert.equal(await act(2, { ...sync, pose: { ...pose, heading: Math.PI + 0.000001 } }), null);
    assert.equal(await act(2, { ...sync, pose: { ...pose, auth: "not allowed" } }), null);
    assert.equal(await act(2, { action: "create" }), null);

    const stale = guest;
    const rejoined = await b.join(host.code!);
    assert.notEqual(rejoined.lease, stale.lease);
    assert.equal(await act(2, sync), null);
    assert.equal(await act(2, { ...sync, action: "leave" }), null);
    await b.sync(rejoined, { ...pose, x: 33 });
    const updated = (await a.sync(host)).peers[0];
    assert.equal(updated.x, 33);
    assert.ok(updated.sequence > seenByA.peers[0].sequence);

    // Invite-only, capacity 4, no other room can be joined while a membership is active.
    const extraRoom = neonhainRoomSchema.parse(await act(3, { action: "create" }));
    assert.equal(await act(2, { action: "join", code: extraRoom.code }), null);
    const c = neonhainRoomSchema.parse(await act(4, { action: "join", code: host.code }));
    await db.query("insert into public.user_blocks values($1,$2)", [id(4), id(5)]);
    assert.equal(await act(5, { action: "join", code: host.code }), null);
    await db.query("delete from public.user_blocks where blocker_id=$1 and blocked_id=$2", [
      id(4),
      id(5),
    ]);
    const d = neonhainRoomSchema.parse(await act(5, { action: "join", code: host.code }));
    assert.equal(await act(6, { action: "join", code: host.code }), null);
    const cSync = { action: "sync", room: c.id, lease: c.lease };
    const dSync = { action: "sync", room: d.id, lease: d.lease };
    await act(4, { ...cSync, pose: { ...pose, x: 44 } });
    const beforeBlock = neonhainSnapshotSchema.parse(
      await act(5, { ...dSync, pose: { ...pose, x: 55 } }),
    );
    assert.ok(beforeBlock.peers.some((peer) => peer.slot === c.slot));
    const visibleBefore = neonhainSnapshotSchema.parse(await act(4, cSync));
    assert.ok(visibleBefore.peers.some((peer) => peer.slot === d.slot));
    await db.query("insert into public.user_blocks values($1,$2)", [id(5), id(4)]);
    assert.ok(
      !neonhainSnapshotSchema.parse(await act(4, cSync)).peers.some((peer) => peer.slot === d.slot),
    );
    assert.ok(
      !neonhainSnapshotSchema.parse(await act(5, dSync)).peers.some((peer) => peer.slot === c.slot),
    );
    await db.query("insert into public.user_blocks values($1,$2)", [id(1), id(4)]);
    await a.sync(host);
    assert.equal(await act(4, cSync), null);
    assert.equal(await act(4, { action: "join", code: host.code }), null);
    for (let n = 0; n < 8; n++) await act(7, { action: "join", code: "22222222" });
    assert.equal(await act(7, { action: "join", code: extraRoom.code }), null);

    await db.query(
      "update neonhain_room_private_v2.members set last_pose_at=clock_timestamp()-interval '9 seconds' where user_id=$1",
      [id(2)],
    );
    assert.ok(!(await a.sync(host)).peers.some((peer) => peer.slot === rejoined.slot));
    await b.leave(rejoined);
    assert.equal(await act(2, { ...sync, lease: rejoined.lease }), null);
    const hostAgain = await a.create();
    assert.notEqual(hostAgain.lease, host.lease);
    assert.equal(await act(1, { action: "leave", room: host.id, lease: host.lease }), null);
    await a.leave(hostAgain);
    assert.equal(await act(4, { action: "join", code: host.code }), null);
    assert.ok(await act(3, { action: "sync", room: extraRoom.id, lease: extraRoom.lease }));

    const hostNew = await a.create();
    const guestNew = await b.join(hostNew.code!);
    await db.query(
      "update neonhain_room_private_v2.members set heartbeat=clock_timestamp()-interval '46 seconds' where user_id=$1",
      [id(1)],
    );
    await assert.rejects(() => b.sync(guestNew), NeonhainRoomUnavailable);
    const closed = await db.query<{ count: number }>(
      "select count(*)::int as count from neonhain_room_private_v2.rooms where id=$1",
      [hostNew.id],
    );
    assert.equal(closed.rows[0].count, 0);
    const restarted = await a.create();
    assert.notEqual(restarted.id, hostNew.id);
    await db.query(
      "update neonhain_room_private_v2.rooms set expires_at=clock_timestamp()-interval '1 second' where id=$1",
      [restarted.id],
    );
    assert.equal(await act(2, { action: "join", code: restarted.code }), null);
    assert.notEqual((await a.create()).id, restarted.id);
  } finally {
    await db.close();
  }
});
