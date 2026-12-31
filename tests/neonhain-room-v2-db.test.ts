import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { createNeonhainRoomApi, neonhainRoomSchema } from "../src/lib/neonhain-room-api";
import type { NeonhainPose } from "../src/lib/neonhain-room-protocol";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const pose: NeonhainPose = { x: 4, z: 7, heading: 0.1, mode: "car", sequence: 20 };

test("two actual SQL clients exchange poses while membership is isolated", async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon nologin;
      create role authenticated nologin;
      create schema auth;
      grant usage on schema auth to anon, authenticated;
      create table auth.users(id uuid primary key);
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

    async function act(n: number, body: Record<string, unknown>, anonymous = false) {
      return db.transaction(async (tx) => {
        await tx.exec("set local role authenticated;");
        await tx.query("select set_config('app.uid',$1,true),set_config('app.jwt',$2,true)", [
          id(n),
          JSON.stringify({ is_anonymous: anonymous }),
        ]);
        const result = await tx.query<{ result: unknown }>(
          "select public.neonhain_room_v2($1::jsonb) as result",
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
    const guest = await b.join(host.code!);
    assert.equal(guest.id, host.id);
    assert.equal(host.slot, 1);
    assert.equal(guest.slot, 2);
    assert.equal(guest.code, undefined);
    assert.notEqual(guest.lease, host.lease);

    assert.deepEqual((await a.sync(host, pose)).peers, []);
    const seenByB = await b.sync(guest, { ...pose, x: 22, mode: "foot" });
    assert.equal(seenByB.peers[0].slot, 1);
    assert.equal(seenByB.peers[0].x, 4);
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
    assert.ok(await act(4, { action: "join", code: host.code }));
    assert.ok(await act(5, { action: "join", code: host.code }));
    assert.equal(await act(6, { action: "join", code: host.code }), null);
    for (let n = 0; n < 8; n++) await act(7, { action: "join", code: "22222222" });
    assert.equal(await act(7, { action: "join", code: extraRoom.code }), null);

    await db.query(
      "update neonhain_room_private_v2.members set last_pose_at=clock_timestamp()-interval '9 seconds' where user_id=$1",
      [id(2)],
    );
    assert.deepEqual((await a.sync(host)).peers, []);
    await b.leave(rejoined);
    assert.equal(await act(2, { ...sync, lease: rejoined.lease }), null);
    const hostAgain = await a.create();
    assert.notEqual(hostAgain.lease, host.lease);
    assert.equal(await act(1, { action: "leave", room: host.id, lease: host.lease }), null);
    await a.leave(hostAgain);
    assert.equal(await act(4, { action: "join", code: host.code }), null);
    assert.ok(await act(3, { action: "sync", room: extraRoom.id, lease: extraRoom.lease }));
  } finally {
    await db.close();
  }
});
