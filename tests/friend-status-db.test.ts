import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

test("friend status: only owner can publish; only confirmed friends see current status", async () => {
  const db = new PGlite();
  const ids = Array.from({ length: 5 }, (_, i) => `00000000-0000-4000-8000-00000000000${i + 1}`);
  const [owner, friend, pending, stranger, guest] = ids;
  try {
    await db.exec(`
      CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
      CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY);
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('app.uid', true), '')::uuid$$;
      CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$SELECT jsonb_build_object('is_anonymous', current_setting('app.guest', true) = 'true')$$;
      GRANT USAGE ON SCHEMA auth TO authenticated, anon, service_role;
      CREATE FUNCTION public.update_updated_at_column() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN NEW.updated_at=now(); RETURN NEW; END;$$;
      INSERT INTO auth.users VALUES ${ids.map((id) => `('${id}')`).join(",")};
    `);
    const schema = readFileSync(
      "supabase/migrations/20260704095648_b6a5ad90-bf4b-4fbe-9cd7-1b9c7d79724b.sql",
      "utf8",
    );
    await db.exec(schema.split("-- Public profiles view")[0]);
    const hardening = readFileSync(
      "supabase/migrations/20261030100000_friend_codes_postfach.sql",
      "utf8",
    );
    const start = hardening.indexOf('DROP POLICY IF EXISTS "Users send friend requests"');
    const end = hardening.indexOf("CREATE OR REPLACE FUNCTION public.friendships_guard", start);
    assert.ok(start >= 0 && end > start);
    await db.exec(hardening.slice(start, end));
    await db.exec(
      `INSERT INTO public.friendships(requester_id, addressee_id,status) VALUES ('${owner}','${friend}','accepted'), ('${owner}','${pending}','pending'), ('${owner}','${guest}','accepted');`,
    );
    await db.exec(readFileSync("docs/security/friend-status/draft.sql", "utf8"));
    const login = async (id: string, isGuest = false, role = "authenticated") => {
      await db.exec(
        `RESET ROLE; SET app.uid = '${id}'; SET app.guest = '${isGuest}'; SET ROLE ${role}`,
      );
    };
    const read = () => db.query<{ body: string }>("SELECT body FROM public.friend_statuses");
    await login(owner);
    await db.query(
      "INSERT INTO public.friend_statuses(user_id,body,duration_hours) VALUES ($1,'Hallo',1)",
      [owner],
    );
    const valid = await db.query<{ valid: boolean }>(
      "SELECT expires_at > now() AND expires_at <= now() + interval '1 hour' AS valid FROM public.friend_statuses",
    );
    assert.equal(valid.rows[0].valid, true);
    await assert.rejects(
      db.query("UPDATE public.friend_statuses SET expires_at = now() + interval '2 years'"),
    );
    await assert.rejects(db.query("UPDATE public.friend_statuses SET duration_hours = 48"));
    await login(friend);
    assert.deepEqual((await read()).rows, [{ body: "Hallo" }]);
    await assert.rejects(
      db.query(
        "INSERT INTO public.friend_statuses(user_id,body,duration_hours) VALUES ($1,'fake',4)",
        [owner],
      ),
    );
    assert.equal(
      (await db.query("UPDATE public.friend_statuses SET body='fake' WHERE user_id=$1", [owner]))
        .affectedRows,
      0,
    );
    assert.equal(
      (await db.query("DELETE FROM public.friend_statuses WHERE user_id=$1", [owner])).affectedRows,
      0,
    );
    await login(pending);
    assert.equal((await read()).rows.length, 0);
    await login(stranger);
    assert.equal((await read()).rows.length, 0);
    await login(guest, true);
    assert.equal((await read()).rows.length, 0);
    await assert.rejects(
      db.query(
        "INSERT INTO public.friend_statuses(user_id,body,duration_hours) VALUES ($1,'guest',1)",
        [guest],
      ),
    );
    await login("", false, "anon");
    await assert.rejects(read());
    await db.exec(
      "RESET ROLE; ALTER TABLE public.friend_statuses DISABLE TRIGGER friend_status_expiry_trg; UPDATE public.friend_statuses SET expires_at=now()-interval '1 second'; ALTER TABLE public.friend_statuses ENABLE TRIGGER friend_status_expiry_trg",
    );
    await login(friend);
    assert.equal((await read()).rows.length, 0);
    await login(owner);
    assert.equal((await read()).rows.length, 1);
    await db.query(
      "UPDATE public.friend_statuses SET body='Neu',duration_hours=4 WHERE user_id=$1",
      [owner],
    );
    await login(friend);
    assert.deepEqual((await read()).rows, [{ body: "Neu" }]);
    await db.query("DELETE FROM public.friendships WHERE requester_id=$1 AND addressee_id=$2", [
      owner,
      friend,
    ]);
    assert.equal((await read()).rows.length, 0);
    await login(owner);
    await db.query("DELETE FROM public.friend_statuses WHERE user_id=$1", [owner]);
    assert.equal((await read()).rows.length, 0);
  } finally {
    await db.close();
  }
});
