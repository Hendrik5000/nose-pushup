import { PGlite } from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const sql = readFileSync(new URL('./trigger_dedup_candidate.sql', import.meta.url), 'utf8');
async function fixture() {
  const db = new PGlite();
  await db.exec(`CREATE TABLE workouts (id int PRIMARY KEY, count int NOT NULL);
  CREATE TABLE counters (kind text PRIMARY KEY, total int NOT NULL DEFAULT 0);
  INSERT INTO counters(kind) VALUES ('xp'),('challenge'),('unrelated');
  CREATE FUNCTION on_workout_inserted() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN UPDATE counters SET total=total+NEW.count WHERE kind='xp'; RETURN NEW; END $$;
  CREATE FUNCTION on_workout_progress_challenges() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN UPDATE counters SET total=total+1 WHERE kind='challenge'; RETURN NEW; END $$;
  CREATE FUNCTION unrelated() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN UPDATE counters SET total=total+1 WHERE kind='unrelated'; RETURN NEW; END $$;
  CREATE TRIGGER on_workout_inserted_trg AFTER INSERT ON public.workouts FOR EACH ROW EXECUTE FUNCTION public.on_workout_inserted();
  CREATE TRIGGER on_workout_progress_challenges_trg AFTER INSERT ON public.workouts FOR EACH ROW EXECUTE FUNCTION public.on_workout_progress_challenges();
  CREATE TRIGGER on_workout_inserted AFTER INSERT ON public.workouts FOR EACH ROW EXECUTE FUNCTION public.on_workout_inserted();
  CREATE TRIGGER on_workout_progress_challenges AFTER INSERT ON public.workouts FOR EACH ROW EXECUTE FUNCTION public.on_workout_progress_challenges();
  CREATE TRIGGER keep_unrelated AFTER INSERT ON public.workouts FOR EACH ROW EXECUTE FUNCTION unrelated();`);
  return db;
}
const totals=async db=>Object.fromEntries((await db.query('SELECT * FROM counters')).rows.map(r=>[r.kind,r.total]));
{
  const db=await fixture();
  await db.exec('INSERT INTO workouts VALUES (1,10)');
  assert.deepEqual(await totals(db),{xp:20,challenge:2,unrelated:1});
  await db.exec(sql); await db.exec(sql);
  assert.deepEqual(await totals(db),{xp:20,challenge:2,unrelated:1});
  await db.exec('INSERT INTO workouts VALUES (2,10)');
  assert.deepEqual(await totals(db),{xp:30,challenge:3,unrelated:2});
  assert.equal((await db.query('SELECT count(*)::int AS n FROM workouts')).rows[0].n,2);
  await db.close(); console.log('Duplicate effects reproduced; exactly one future XP/challenge effect, unrelated trigger and old totals retained; repeat safe.');
}
for(const setup of [
  'DROP TRIGGER on_workout_progress_challenges ON workouts',
  'ALTER TABLE workouts DISABLE TRIGGER on_workout_progress_challenges',
  'DROP TRIGGER on_workout_progress_challenges_trg ON workouts; CREATE TRIGGER on_workout_progress_challenges_trg AFTER INSERT ON workouts FOR EACH ROW EXECUTE FUNCTION unrelated()',
  'CREATE TRIGGER unexpected AFTER INSERT ON workouts FOR EACH ROW EXECUTE FUNCTION on_workout_progress_challenges()'
]) {
  const db=await fixture(); await db.exec(setup);
  await assert.rejects(db.exec(sql), /Canonical workout trigger not confirmed|Unexpected legacy trigger|Unexpected additional workout trigger/);
  await db.exec('ROLLBACK');
  assert.equal((await db.query("SELECT count(*)::int AS n FROM pg_trigger WHERE tgrelid='public.workouts'::regclass AND tgname='on_workout_inserted_trg'")).rows[0].n,1);
  await db.close();
}
console.log('Four unexpected schemas rejected atomically; earlier trigger removal rolled back.');
