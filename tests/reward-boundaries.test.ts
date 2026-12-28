import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";

test("isolated PostgreSQL: role, chat, profile and battle boundaries", async () => {
  const db = new PGlite();
  const a = crypto.randomUUID(),
    b = crypto.randomUUID(),
    outsider = crypto.randomUUID(),
    match = crypto.randomUUID();
  const sql = (q: string) => db.exec(q);
  const asUser = (id: string) => sql(`reset role; set role authenticated; set app.subject='${id}'`);
  const denied = (q: string) => assert.rejects(sql(q), { code: "42501" });
  const action = (op: string) => db.query(`select battle_action('${match}','${op}') as result`);
  try {
    await sql(`
 create role authenticated; create role anon; create role service_role;
 create schema auth; grant usage on schema auth to authenticated;
 create function auth.uid() returns uuid language sql as $$ select current_setting('app.subject')::uuid $$;
 create function auth.jwt() returns jsonb language sql as $$select '{}'::jsonb$$;
 create table auth.users(id uuid primary key);
 insert into auth.users values ('${a}'),('${b}'),('${outsider}');
 create table profiles(id uuid primary key,display_name text,xp int default 0,weight_kg int);
 insert into profiles values ('${a}','A',123,70),('${b}','B',456,80);
 alter table profiles enable row level security;
 create policy initial on profiles for select using(true);
 create policy self_insert on profiles for insert with check(id=auth.uid());
 create table friendships(requester_id uuid,addressee_id uuid,status text);
 create table workouts(id uuid,user_id uuid,count int);
 grant insert on workouts to authenticated;
 create table season_scores(points int);
 create function on_workout_season_points() returns trigger language plpgsql as $$
 begin insert into public.season_scores values(new.count); return new; end$$;
 create trigger on_workout_season_points after insert on workouts for each row execute function on_workout_season_points();
 create table user_achievements(seen boolean,achievement_id uuid);
 create table user_challenges(progress int);
 create table battles(id uuid primary key,code text,host_id uuid,guest_id uuid,is_bot boolean,
 status text,mode text,target_reps int,duration_s int,rematch_of uuid,started_at timestamptz,
 ends_at timestamptz,host_count int,guest_count int,winner_id uuid);
 create table battle_reps(battle_id uuid,user_id uuid,count int,created_at timestamptz);
 grant select,insert,update,delete on battles,battle_reps,user_achievements,user_challenges to authenticated;
 grant select,insert on profiles to authenticated;
 grant update(guest_id) on battles to authenticated;
 insert into battles(id,host_id,guest_id,is_bot,status,mode,target_reps,duration_s)
 values ('${match}','${a}','${b}',false,'waiting','first_to',1,60);
 create table settlements(id uuid);
 create function settle() returns trigger language plpgsql as $$begin
 if new.status='finished' then insert into public.settlements values(new.id); end if; return new; end$$;
 create trigger on_battle_finished after update of status on battles for each row execute function settle();
 create trigger on_battle_finished_trg after update on battles for each row execute function settle();
 `);
    for (const name of [
      "20261101152000_global_admin_roles",
      "20261227200000_leitstelle_chat",
      "20261228120000_reward_boundaries",
      "20261228121000_verified_season",
    ])
      await sql(readFileSync("supabase/migrations/" + name + ".sql", "utf8"));
    await asUser(outsider);
    await sql(`insert into workouts values('${match}','${outsider}',20)`);
    const credit = `insert into verified_season_entries(workout_id,user_id,count) values('${match}','${outsider}',20)`;
    await denied(credit);
    await sql("reset role");
    assert.equal((await db.query("select * from season_scores")).rows.length, 0);
    await sql(credit);
    await assert.rejects(sql(credit), { code: "23505" });
    assert.deepEqual((await db.query("select * from season_scores")).rows, [{ points: 20 }]);
    await asUser(outsider);
    await denied("select * from leitstelle_chat_messages");
    await denied("select * from leitstelle_chat_members");
    await denied("select leitstelle_chat_store('ready','{}')");
    await denied(`select grant_global_role('${outsider}','admin')`);
    await denied(`insert into profiles(id,xp) values('${outsider}',999)`);
    await sql(`insert into profiles(id,display_name) values('${outsider}','C')`);
    await denied("delete from user_challenges");
    await denied("update user_achievements set achievement_id=null");
    await sql("update user_achievements set seen=true");
    await denied("update battles set guest_id=null");
    await denied("update battles set winner_id=null");
    await denied("insert into battle_reps(count) values(1)");
    await assert.rejects(action("start"), { code: "42501" });
    await asUser(b);
    await assert.rejects(action("start"), /Cannot start/);
    await asUser(a);
    assert.deepEqual((await db.query("select xp from profiles")).rows, [{ xp: 123 }]);
    assert.deepEqual(
      (await db.query(`select * from competition_names(array['${b}','${outsider}']::uuid[])`)).rows,
      [{ id: b, display_name: "B" }],
    );
    await action("start");
    await assert.rejects(action("finish"), /still running/);
    await asUser(outsider);
    await assert.rejects(action("tap"), { code: "42501" });
    await assert.rejects(action("finish"), { code: "42501" });
    await asUser(b);
    await action("tap");
    await assert.rejects(action("tap"), /Inactive/);
    await asUser(a);
    const expected = [{ result: { host_count: 0, guest_count: 1, winner_id: b } }];
    assert.deepEqual((await action("finish")).rows, expected);
    assert.deepEqual((await action("finish")).rows, expected);
    await sql("reset role");
    assert.equal((await db.query("select * from settlements")).rows.length, 1);

    // Advance only the synthetic match clock. A late rep must never change settlement.
    await sql(`update battles set status='active',mode='timed',started_at=now()-interval '65 seconds',
      ends_at=now()-interval '5 seconds' where id='${match}'`);
    await asUser(a);
    await assert.rejects(action("tap"), /Invalid tap/);
    assert.deepEqual((await action("finish")).rows, [
      { result: { host_count: 0, guest_count: 0, winner_id: null } },
    ]);
    await sql("reset role; set role anon");
    await assert.rejects(action("finish"), { code: "42501" });
    await denied("select * from leitstelle_chat_messages");
  } finally {
    await db.close();
  }
});
