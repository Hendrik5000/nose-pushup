import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

test("Mira saves and edits own opted-in notes through the narrow RPC without broad UPDATE rights", async () => {
  const db = new PGlite();
  const a = "00000000-0000-4000-8000-000000000001";
  const b = "00000000-0000-4000-8000-000000000002";
  const stamp = "2026-12-30T12:00:00Z";
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema auth; grant usage on schema auth to anon,authenticated,service_role;
      create table auth.users(id uuid primary key);
      insert into auth.users values ('${a}'), ('${b}');
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('app.uid',true),'')::uuid $$;
      create function auth.jwt() returns jsonb language sql stable as $$
        select coalesce(nullif(current_setting('app.jwt',true),'')::jsonb,'{}'::jsonb) $$;
    `);
    const registered = await readFile(
      new URL("../supabase/migrations/20261030100000_friend_codes_postfach.sql", import.meta.url),
      "utf8",
    );
    const start = registered.indexOf("CREATE OR REPLACE FUNCTION public.is_registered_user()");
    const end = registered.indexOf("-- Random 8-character code", start);
    assert.ok(start >= 0 && end > start);
    await db.exec(registered.slice(start, end));
    for (const migration of [
      "20261129120000_mira_memory_sync.sql",
      "20261231063400_mira_memory_save_expected_owner.sql",
      "20261231064600_mira_memory_delete_tombstones.sql",
    ]) {
      await db.exec(
        await readFile(new URL("../supabase/migrations/" + migration, import.meta.url), "utf8"),
      );
    }
    const owner = (id: string, guest = false) =>
      db.exec(
        `reset role; set role authenticated; select set_config('app.uid','${id}',false); select set_config('app.jwt','{"is_anonymous":${guest}}',false);`,
      );
    const put = async (id: string, note: string, text: string, expected: string | null = null) =>
      (
        await db.query<{ saved: boolean }>(
          "select public.mira_memory_save_for_owner($1,$2,$3,'manual',$4,$5) as saved",
          [id, note, text, stamp, expected],
        )
      ).rows[0].saved;
    await owner(a);
    assert.equal(await put(a, "note-a", "Original"), true);
    assert.equal(await put(a, "note-a", "Original"), true);
    assert.equal(await put(a, "note-a", "Edited", "Original"), true);
    assert.equal(await put(a, "note-a", "Stale", "Original"), false);
    assert.equal(await put(a, "note-a", "Edited", "Original"), true);
    assert.equal(await put(a, "note-a", "Overwrite"), false);
    await assert.rejects(put(a, "note-b", "x".repeat(281)));
    await assert.rejects(db.query("update public.mira_memory_notes set text='Direct'"));
    await owner(b);
    assert.deepEqual((await db.query("select id from public.mira_memory_notes")).rows, []);
    assert.equal(await put(b, "note-a", "Foreign", "Edited"), false);
    await assert.rejects(put(a, "note-a", "Foreign"));
    await owner(a, true);
    await assert.rejects(put(a, "note-a", "Guest", "Edited"));
    await db.exec("reset role; set role anon");
    await assert.rejects(put(a, "note-a", "Anonymous", "Edited"));
    await db.exec("reset role");
    assert.deepEqual(
      (await db.query("select id,text,user_id from public.mira_memory_notes")).rows,
      [{ id: "note-a", text: "Edited", user_id: a }],
    );
    const acl = await db.query(
      "select has_table_privilege('authenticated','public.mira_memory_notes','UPDATE') as direct_update,has_function_privilege('anon','public.mira_memory_save_for_owner(uuid,text,text,text,timestamptz,text)','EXECUTE') as anon_exec",
    );
    assert.deepEqual(acl.rows, [{ direct_update: false, anon_exec: false }]);
    const remove = (id: string, ids: string[], clear: string | null = null) =>
      db.query("select public.mira_memory_delete_for_owner($1,$2,$3)", [id, ids, clear]);
    const tombstones = async (id: string, ids: string[]) =>
      (
        await db.query<{ ids: string[] }>(
          "select public.mira_memory_deleted_ids_for_owner($1,$2) as ids",
          [id, ids],
        )
      ).rows[0].ids;
    await owner(a);
    await remove(a, ["note-a", "offline"]);
    assert.deepEqual(await tombstones(a, ["note-a", "offline", "not-deleted"]), [
      "note-a",
      "offline",
    ]);
    await assert.rejects(put(a, "note-a", "Recreated"));
    await assert.rejects(
      db.query(
        "insert into public.mira_memory_notes(id,user_id,text,source,created_at) values ('offline',$1,'stale','manual',$2)",
        [a, stamp],
      ),
    );
    assert.equal(await put(a, "new-a", "New"), true);
    await owner(b);
    await assert.rejects(remove(a, ["new-a"]));
    assert.deepEqual(await tombstones(b, ["note-a"]), []);
    assert.equal(await put(b, "note-b", "Private"), true);
    await owner(a);
    await remove(a, [], "clear-1");
    assert.equal(await put(a, "new-after-clear", "Fresh"), true);
    await remove(a, [], "clear-1");
    assert.deepEqual((await db.query("select id from public.mira_memory_notes")).rows, [
      { id: "new-after-clear" },
    ]);
    await owner(a, true);
    await assert.rejects(remove(a, ["new-after-clear"]));
    await db.exec("reset role; set role anon");
    await assert.rejects(remove(a, ["new-after-clear"]));
    await assert.rejects(tombstones(a, ["note-a"]));
    await db.exec("reset role; set role service_role");
    await assert.rejects(remove(a, ["new-after-clear"]));
    await db.exec("reset role; set role authenticated");
    await assert.rejects(db.query("select note_id from alo_mira_memory_private.deleted_note_ids"));
    await db.exec("reset role");
    assert.deepEqual((await db.query("select id from public.mira_memory_notes order by id")).rows, [
      { id: "new-after-clear" },
      { id: "note-b" },
    ]);
    await db.query("delete from auth.users where id=$1", [a]);
    assert.deepEqual(
      (await db.query("select user_id from alo_mira_memory_private.deleted_note_ids")).rows,
      [],
    );
  } finally {
    await db.close();
  }
});
