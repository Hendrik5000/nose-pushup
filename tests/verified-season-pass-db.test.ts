import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
test("isolated read-only season pass uses unique verified events and authorizes only own account", async () => {
  const db = new PGlite(),
    a = crypto.randomUUID(),
    b = crypto.randomUUID(),
    season = crypto.randomUUID(),
    old = crypto.randomUUID(),
    entry = crypto.randomUUID();
  const sql = (q: string) => db.exec(q);
  const asUser = (id: string, guest = false) =>
    sql(`RESET ROLE; SET ROLE authenticated; SET app.subject='${id}'; SET app.guest='${guest}';`);
  const pass = async (s = season) =>
    (
      await db.query<{ value: { verifiedEvents: number; owner: string; seasonId: string } }>(
        "SELECT alo_verified_season_pass($1) AS value",
        [s],
      )
    ).rows[0].value;
  try {
    await sql(`
      CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role;
      CREATE SCHEMA auth; GRANT USAGE ON SCHEMA auth TO authenticated;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT NULLIF(current_setting('app.subject',true),'')::uuid$$;
      CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$SELECT jsonb_build_object('is_anonymous',current_setting('app.guest',true))$$;
      CREATE TABLE auth.users(id uuid PRIMARY KEY);
      INSERT INTO auth.users VALUES ('${a}'),('${b}');
      CREATE TABLE seasons(id uuid PRIMARY KEY,starts_on date,ends_on date,active boolean);
      INSERT INTO seasons VALUES ('${season}',(now() AT TIME ZONE 'UTC')::date-1,(now() AT TIME ZONE 'UTC')::date+1,true),('${old}',date '2020-01-01',date '2020-01-02',false);
      CREATE TABLE workouts(id uuid PRIMARY KEY,user_id uuid,count integer);
      GRANT INSERT ON workouts TO authenticated;
      CREATE TABLE season_scores(points int);
      INSERT INTO season_scores VALUES(999);
      CREATE FUNCTION on_workout_season_points() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN INSERT INTO season_scores VALUES(NEW.count); RETURN NEW; END$$;
      CREATE TRIGGER on_workout_season_points AFTER INSERT ON workouts FOR EACH ROW EXECUTE FUNCTION on_workout_season_points();
    `);
    await sql(readFileSync("supabase/migrations/20261228121000_verified_season.sql", "utf8"));
    await sql(readFileSync("docs/security/verified-season-pass/draft.sql", "utf8"));
    await asUser(a);
    await sql(`INSERT INTO workouts VALUES ('${entry}','${a}',1000)`);
    assert.equal((await pass()).verifiedEvents, 0);
    await assert.rejects(
      sql(
        `INSERT INTO verified_season_entries(workout_id,user_id,count) VALUES ('${entry}','${a}',1000)`,
      ),
      { code: "42501" },
    );
    await assert.rejects(sql("SELECT * FROM verified_season_entries"), { code: "42501" });
    await sql("RESET ROLE");
    await sql(
      `INSERT INTO verified_season_entries(workout_id,user_id,count,verified_at) VALUES ('${entry}','${a}',2,now()),(gen_random_uuid(),'${b}',8,now()),(gen_random_uuid(),'${a}',100,now()-interval '30 days'),(gen_random_uuid(),'${a}',100,now()+interval '1 hour')`,
    );
    await assert.rejects(
      sql(
        `INSERT INTO verified_season_entries(workout_id,user_id,count) VALUES ('${entry}','${a}',100)`,
      ),
      { code: "23505" },
    );
    const before = (await db.query("SELECT * FROM season_scores ORDER BY points")).rows;
    await asUser(a);
    assert.deepEqual(await pass(), { owner: a, seasonId: season, verifiedEvents: 1 });
    assert.equal((await pass()).verifiedEvents, 1);
    await assert.rejects(pass(old), { code: "22023" });
    await asUser(b);
    assert.deepEqual(await pass(), { owner: b, seasonId: season, verifiedEvents: 1 });
    await asUser(a, true);
    await assert.rejects(pass(), { code: "42501" });
    await sql("RESET ROLE; SET ROLE anon");
    await assert.rejects(pass(), { code: "42501" });
    await sql("RESET ROLE; SET ROLE service_role");
    await assert.rejects(pass(), { code: "42501" });
    await sql("RESET ROLE");
    assert.deepEqual((await db.query("SELECT * FROM season_scores ORDER BY points")).rows, before);
  } finally {
    await db.close();
  }
});
