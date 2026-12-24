import { PGlite } from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const read=n=>readFileSync(new URL(n,import.meta.url),'utf8');
const candidate=read('candidate.sql');
const sources=[
 ['original.sql','fc6542859134f4bc2e05feced4f5d2f04e400ae0'],
 ['july.sql','3af66d270c4dd4fedb18a5518c991186e8e4fbfb'],
 ['aug-drop.sql','61045fb768aae6c8c06603baf5b38be31f14e7dc'],
 ['aug-canonical.sql','ea94201fd1bb8936857c86d4a71979b4b6723505']
];
for(const [file,sha] of sources){const b=Buffer.from(read(file));assert.equal(createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),sha);}
const extract=(file,re)=>{const s=read(file).match(re)?.[0];assert.ok(s);return s};
const fn=extract('original.sql',/CREATE OR REPLACE FUNCTION public\.on_battle_finished\(\)[\s\S]*?\$\$;/);
const first=extract('original.sql',/CREATE TRIGGER trg_on_battle_finished[\s\S]*?EXECUTE FUNCTION public\.on_battle_finished\(\);/);
const legacy=extract('july.sql',/DROP TRIGGER IF EXISTS on_battle_finished_trg[\s\S]*?EXECUTE FUNCTION public\.on_battle_finished\(\);/);
const drop=extract('aug-drop.sql',/DROP TRIGGER IF EXISTS trg_on_battle_finished ON public\.battles;/);
const canonical=extract('aug-canonical.sql',/CREATE TRIGGER on_battle_finished[\s\S]*?EXECUTE FUNCTION public\.on_battle_finished\(\);/);
const a='10000000-0000-4000-8000-000000000001',b='10000000-0000-4000-8000-000000000002',c='10000000-0000-4000-8000-000000000003';
async function fixture(){
 let db=new PGlite();
 await db.exec(`CREATE TABLE profiles(id uuid PRIMARY KEY,battle_wins int DEFAULT 0,battle_losses int DEFAULT 0,updated_at timestamptz);
 CREATE TABLE battles(id int PRIMARY KEY,status text NOT NULL,host_id uuid NOT NULL,guest_id uuid,winner_id uuid,is_bot boolean NOT NULL DEFAULT false,score int DEFAULT 0);
 INSERT INTO profiles(id) VALUES ('${a}'),('${b}'),('${c}');
 CREATE TABLE unrelated(n int DEFAULT 0);INSERT INTO unrelated VALUES(0);
 CREATE FUNCTION unrelated() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN UPDATE unrelated SET n=n+1;RETURN NEW;END$$;
 CREATE TRIGGER unrelated_battle AFTER UPDATE ON battles FOR EACH ROW EXECUTE FUNCTION unrelated();
 ${fn}\n${first}\n${legacy}\n${drop}\n${canonical}`);
 return db;
}
const standings=async d=>(await d.query('SELECT battle_wins,battle_losses FROM profiles ORDER BY id')).rows;
const battle=async(d,id,winner,bot=false)=>{await d.exec(`INSERT INTO battles(id,status,host_id,guest_id,is_bot) VALUES(${id},'active','${a}',${bot?'NULL':"'"+b+"'"},${bot});UPDATE battles SET status='finished',winner_id=${winner?"'"+winner+"'":'NULL'} WHERE id=${id};`)};
{
 const d=await fixture();await battle(d,1,a);
 assert.deepEqual(await standings(d),[{battle_wins:2,battle_losses:0},{battle_wins:0,battle_losses:2},{battle_wins:0,battle_losses:0}]);
 await d.exec(candidate);await d.exec(candidate);
 assert.deepEqual(await standings(d),[{battle_wins:2,battle_losses:0},{battle_wins:0,battle_losses:2},{battle_wins:0,battle_losses:0}]);
 await battle(d,2,b);await d.exec('UPDATE battles SET score=9 WHERE id=2;UPDATE battles SET status=\'finished\' WHERE id=2');
 await battle(d,3,null);await battle(d,4,a,true);
 assert.deepEqual(await standings(d),[{battle_wins:3,battle_losses:1},{battle_wins:1,battle_losses:2},{battle_wins:0,battle_losses:0}]);
 assert.equal((await d.query('SELECT n FROM unrelated')).rows[0].n,6);
 await d.close();
 console.log('Exact original function + migration trigger names: double awards reproduced; new settlements once, bot/tie/unchanged status correct; unrelated trigger, previous totals retained; repeat safe.');
}
for(const setup of [
 'DROP TRIGGER on_battle_finished ON battles',
 'ALTER TABLE battles DISABLE TRIGGER on_battle_finished',
 'DROP TRIGGER on_battle_finished ON battles; CREATE TRIGGER on_battle_finished AFTER UPDATE ON battles FOR EACH ROW EXECUTE FUNCTION on_battle_finished()',
 'DROP TRIGGER on_battle_finished_trg ON battles; CREATE TRIGGER on_battle_finished_trg AFTER UPDATE ON battles FOR EACH ROW EXECUTE FUNCTION unrelated()',
 'CREATE TRIGGER unexpected AFTER UPDATE ON battles FOR EACH ROW EXECUTE FUNCTION on_battle_finished()',
 'CREATE OR REPLACE FUNCTION on_battle_finished() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER AS $$BEGIN RETURN NEW;END$$'
]){
 const d=await fixture(); await d.exec(setup);
 await assert.rejects(d.exec(candidate),/settlement function not confirmed|Canonical battle settlement trigger not confirmed|Unexpected legacy battle settlement trigger|Unexpected additional battle settlement trigger/);
 await d.exec('ROLLBACK');
 assert.equal((await d.query("SELECT count(*)::int AS n FROM pg_trigger WHERE tgrelid='public.battles'::regclass AND tgname='on_battle_finished_trg'")).rows[0].n,1);
 await d.close();
}
console.log('Six unexpected function/trigger variants rejected atomically; previous data untouched.');
