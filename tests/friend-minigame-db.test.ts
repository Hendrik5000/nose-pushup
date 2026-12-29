import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

test("shared minigame: participant-only invitation, revision and turn guards, authoritative outcome", async () => {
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
    await db.exec(readFileSync("docs/security/friend-minigames/draft.sql", "utf8"));
    const login = async (id: string, isGuest = false, role = "authenticated") => {
      await db.exec(
        `RESET ROLE; SET app.uid = '${id}'; SET app.guest = '${isGuest}'; SET ROLE ${role}`,
      );
    };
    type Round = {
      id: string;
      board: string;
      phase: string;
      revision: number;
      winner: string | null;
    };
    const read = () =>
      db.query<Round>("SELECT id,board,phase,revision,winner FROM public.friend_minigame_rounds");
    await login(owner);
    await assert.rejects(
      db.query(
        "INSERT INTO public.friend_minigame_rounds(friendship_id,host_id,guest_id) SELECT id,$1,$2 FROM public.friendships WHERE (requester_id=$1 AND addressee_id=$2) OR (requester_id=$2 AND addressee_id=$1)",
        [owner, pending],
      ),
    );
    await db.query(
      "INSERT INTO public.friend_minigame_rounds(friendship_id,host_id,guest_id) SELECT id,$1,$2 FROM public.friendships WHERE (requester_id=$1 AND addressee_id=$2) OR (requester_id=$2 AND addressee_id=$1)",
      [owner, friend],
    );
    const id = (await read()).rows[0].id;
    const update = (board: string, phase: string, revision: number, roundId = id) =>
      db.query<Round>(
        "UPDATE public.friend_minigame_rounds SET board=$1,phase=$2,revision=$3 WHERE id=$4 RETURNING id,board,phase,revision,winner",
        [board, phase, revision, roundId],
      );
    await assert.rejects(update(".........", "active", 1));
    await login(stranger);
    assert.equal((await read()).rows.length, 0);
    assert.equal((await update(".........", "active", 1)).rows.length, 0);
    await login(friend);
    assert.equal((await read()).rows[0].phase, "pending");
    await assert.rejects(
      db.query(
        "INSERT INTO public.friend_minigame_rounds(friendship_id,host_id,guest_id) SELECT id,$1,$2 FROM public.friendships WHERE (requester_id=$1 AND addressee_id=$2) OR (requester_id=$2 AND addressee_id=$1)",
        [friend, owner],
      ),
    );
    assert.equal((await update(".........", "active", 1)).rows[0].revision, 1);
    await assert.rejects(update("O........", "active", 2));
    await login(owner);
    await assert.rejects(update("XX.......", "active", 2));
    await assert.rejects(update("X........", "finished", 2));
    assert.equal((await update("X........", "active", 2)).rows[0].board, "X........");
    await assert.rejects(update("X.......X", "active", 2));
    await login(friend);
    assert.equal((await read()).rows[0].board, "X........");
    await assert.rejects(update("O........", "active", 3));
    await update("X..O.....", "active", 3);
    await login(owner);
    await update("XX.O.....", "active", 4);
    await login(friend);
    await update("XX.OO....", "active", 5);
    await login(owner);
    const won = (await update("XXXOO....", "active", 6)).rows[0];
    assert.equal(won.phase, "finished");
    assert.equal(won.winner, "X");
    await assert.rejects(update("XXXOO....", "cancelled", 7));
    await assert.rejects(
      db.query("UPDATE public.friend_minigame_rounds SET winner='O' WHERE id=$1", [id]),
    );
    await login(friend);
    assert.equal((await read()).rows[0].winner, "X");
    await db.query(
      "INSERT INTO public.friend_minigame_rounds(friendship_id,host_id,guest_id) SELECT id,$1,$2 FROM public.friendships WHERE (requester_id=$1 AND addressee_id=$2) OR (requester_id=$2 AND addressee_id=$1)",
      [friend, owner],
    );
    const second = (await read()).rows.find((r) => r.id !== id)!;
    assert.equal(second.phase, "pending");
    assert.equal(second.board, ".........");
    await login(owner);
    await update(".........", "active", 1, second.id);
    // Friend is X in the new round. Complete a drawn match with no premature win.
    const moves = [0, 1, 2, 4, 3, 5, 7, 6, 8];
    const board = [..."........."];
    for (const [index, cell] of moves.entries()) {
      await login(index % 2 === 0 ? friend : owner);
      board[cell] = index % 2 === 0 ? "X" : "O";
      const confirmed = (await update(board.join(""), "active", index + 2, second.id)).rows[0];
      assert.equal(confirmed.phase, index === 8 ? "finished" : "active");
      if (index === 8) assert.equal(confirmed.winner, "draw");
    }

    await login(guest, true);
    assert.equal((await read()).rows.length, 0);
    await assert.rejects(
      db.query(
        "INSERT INTO public.friend_minigame_rounds(friendship_id,host_id,guest_id) SELECT id,$1,$2 FROM public.friendships WHERE (requester_id=$1 AND addressee_id=$2) OR (requester_id=$2 AND addressee_id=$1)",
        [guest, owner],
      ),
    );
    await login("", false, "anon");
    await assert.rejects(read());
    await login(friend);
    await db.query("DELETE FROM public.friendships WHERE requester_id=$1 AND addressee_id=$2", [
      owner,
      friend,
    ]);
    assert.equal((await read()).rows.length, 0);
    await login(owner);
    assert.equal((await read()).rows.length, 0);
  } finally {
    await db.close();
  }
});
