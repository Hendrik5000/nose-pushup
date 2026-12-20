const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const { PGlite } = require(process.env.PGLITE_PATH ?? "@electric-sql/pglite");

test("private rooms in disposable PostgreSQL distinguish members, outsiders and guests", async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon nologin;
      create role authenticated nologin;
      create schema auth;
      grant usage on schema auth to anon, authenticated;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
      $$;
      create function auth.jwt() returns jsonb language sql stable as $$
        select coalesce(nullif(current_setting('request.jwt.claims',true), '')::jsonb,'{}'::jsonb)
      $$;
    `);
    await db.exec(readFileSync(path.join(__dirname, "../staging/neonhain-room.sql"), "utf8"));
    const user = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
    for (let i = 1; i <= 7; i++) await db.query("insert into auth.users values($1)", [user(i)]);
    async function act(n, body, anonymous = false) {
      return db.transaction(async (tx) => {
        await tx.exec("set local role authenticated;");
        await tx.query(
          "select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claims',$2,true)",
          [user(n), JSON.stringify({ is_anonymous: anonymous })],
        );
        return (
          await tx.query("select public.neonhain_room($1::jsonb) as result", [JSON.stringify(body)])
        ).rows[0].result;
      });
    }
    await assert.rejects(
      () =>
        db.transaction(async (tx) => {
          await tx.exec("set local role anon; select public.neonhain_room('{}');");
        }),
      /permission denied/,
    );
    await assert.rejects(() => act(7, { action: "create" }, true), /sign-in required/i);
    assert.deepEqual(
      (
        await db.query(
          "select has_table_privilege('authenticated','neonhain_room_private.rooms','select') as visible",
        )
      ).rows,
      [{ visible: false }],
    );
    const created = await act(1, { action: "create" });
    assert.match(created.code, /^[A-HJ-NP-Z2-9]{8}$/);
    const room = created.id;
    assert.deepEqual(await act(1, { action: "create" }), created);
    assert.equal(await act(6, { action: "sync", room }), null);
    assert.equal(await act(6, { action: "leave", room }), null);
    assert.deepEqual(await act(2, { action: "join", code: created.code }), { id: room, slot: 2 });
    const pose = { x: 22, z: 1, heading: 1, mode: "car", sequence: 50 };
    assert.equal(await act(2, { action: "sync", room, pose: { ...pose, x: 1501 } }), null);
    const h = await act(1, { action: "sync", room, pose });
    assert.deepEqual(h.peers, []);
    const g = await act(2, { action: "sync", room, pose: { ...pose, x: -12 } });
    assert.deepEqual(g.peers, [{ ...pose, slot: 1, sequence: 0 }]);
    assert.deepEqual((await act(1, { action: "sync", room })).peers, [
      { ...pose, x: -12, slot: 2, sequence: 0 },
    ]);
    assert.deepEqual(await act(3, { action: "join", code: created.code }), { id: room, slot: 3 });
    assert.deepEqual(await act(4, { action: "join", code: created.code }), { id: room, slot: 4 });
    assert.equal(await act(5, { action: "join", code: created.code }), null);
    assert.equal(await act(2, { action: "leave", room }), true);
    assert.equal(await act(2, { action: "sync", room }), null);
    assert.deepEqual(await act(2, { action: "join", code: created.code }), { id: room, slot: 2 });
    assert.equal(await act(1, { action: "leave", room }), true);
    assert.equal(await act(3, { action: "sync", room }), null);
    assert.equal(await act(4, { action: "join", code: created.code }), null);
    const fresh = await act(1, { action: "create" });
    const wrongCode = fresh.code[0] === "A" ? "BBBBBBBB" : "AAAAAAAA";
    for (let i = 0; i < 8; i++)
      assert.equal(await act(6, { action: "join", code: wrongCode }), null);
    assert.equal(await act(6, { action: "join", code: fresh.code }), null);
    await db.query(
      "update neonhain_room_private.rooms set expires_at=clock_timestamp()-interval '1 second' where id=$1",
      [fresh.id],
    );
    assert.equal(await act(1, { action: "sync", room: fresh.id }), null);
    assert.notEqual((await act(1, { action: "create" })).id, fresh.id);
  } finally {
    await db.close();
  }
});
