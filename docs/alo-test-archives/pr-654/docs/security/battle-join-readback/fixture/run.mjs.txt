import assert from "node:assert/strict";
import {createRequire} from "node:module";
import path from "node:path";
const require=createRequire(import.meta.url);
const esbuild=require("../../../neonhain-theme9-room/node_modules/esbuild");
await esbuild.build({stdin:{contents:`
import {state, reset,supabaseAdmin} from "./db";
import {joinBattle,findMatch,startBattle,finishBattle} from "../candidate/battle.functions";
import {test} from "node:test";
import assert from "node:assert/strict";
const waiting={id:"room",code:"ABCD12",host_id:"host",guest_id:null,status:"waiting",is_bot:false,duration_s:60,mode:"timed",target_reps:0,host_count:0,guest_count:0,winner_id:null};
const context=(userId)=>({userId,supabase:supabaseAdmin});
const join=(id)=>joinBattle({code:waiting.code},context(id));
const match=(id)=>findMatch({duration_s:60,mode:"timed"},context(id));
const finish=(id,h,g)=>finishBattle({id:"room",host_count:h,guest_count:g},context(id));
test("join notifies only for the confirmed returned row; same guest retry is idempotent",async()=>{
 reset(waiting);assert.deepEqual(await join("guest-a"),{id:"room"});assert.equal(state.updates,1);assert.equal(state.notifications.length,1);assert.deepEqual(await join("guest-a"),{id:"room"});assert.equal(state.notifications.length,1);await assert.rejects(join("guest-b"),/besetzt/);assert.equal(state.rows[0].guest_id,"guest-a")
});
test("join race losing the conditional update does not report membership or notify host",async()=>{
 reset(waiting);state.onUpdate=row=>{row.guest_id="guest-b"};await assert.rejects(join("guest-c"),/besetzt|verfügbar/);assert.equal(state.rows[0].guest_id,"guest-b");assert.equal(state.updates,0);assert.equal(state.notifications.length,0);
});
test("matchmaking creates a waiting room instead of claiming an occupied room",async()=>{
 reset(waiting);state.onUpdate=row=>{row.guest_id="other"};const result=await match("candidate");assert.equal(result.matched,false);assert.equal(result.id,"created-1");assert.equal(state.rows[0].guest_id,"other");assert.equal(state.rows[1].host_id,"candidate");
 reset(waiting);assert.deepEqual(await match("match"),{id:"room",code:"ABCD12",matched:true});assert.equal(state.rows[0].guest_id,"match");
});
test("denied join and matchmaking do not notify or invent membership",async()=>{
 reset(waiting);state.deny=true;await assert.rejects(join("denied"),/nicht bestätigt/);assert.equal(state.notifications.length,0);assert.equal(state.rows[0].guest_id,null);await assert.rejects(match("denied-match"),/nicht bestätigt/);assert.equal(state.rows.length,1);assert.equal(state.updates,0);
});
test("start cannot report success from a zero-row or denied update",async()=>{
 reset({...waiting,guest_id:"guest-a"});state.onUpdate=row=>{row.status="cancelled"};await assert.rejects(startBattle({id:"room"},context("host")),/nicht bestätigt/);
 reset({...waiting,guest_id:"guest-a"});state.deny=true;await assert.rejects(startBattle({id:"room"},context("host")),/nicht bestätigt/);
 reset({...waiting,guest_id:"guest-a"});assert.deepEqual(await startBattle({id:"room"},context("host")),{ok:true});assert.equal(state.rows[0].status,"active");
});
test("finished result readback is idempotent and only participants may read",async()=>{
 reset({...waiting,guest_id:"guest-a",status:"finished",host_count:20,guest_count:30,winner_id:"guest-a"});
 assert.deepEqual(await finish("host",999,0),{winner_id:"guest-a",host_count:20,guest_count:30});assert.equal(state.updates,0);
 await assert.rejects(finish("outsider",0,0),/Kein Teilnehmer/);
});
test("competing finalizer cannot overwrite final result, returned values from storage",async()=>{
 reset({...waiting,guest_id:"guest-a",status:"active"});state.onUpdate=row=>Object.assign(row,{status:"finished",winner_id:"guest-a",host_count:8,guest_count:10});
 assert.deepEqual(await finish("host",100,1),{winner_id:"guest-a",host_count:8,guest_count:10});assert.equal(state.updates,0);
 reset({...waiting,guest_id:"guest-a",status:"active"});assert.deepEqual(await finish("host",12,4),{winner_id:"host",host_count:12,guest_count:4});assert.equal(state.updates,1);assert.deepEqual(await finish("guest-a",1,100),{winner_id:"host",host_count:12,guest_count:4});assert.equal(state.updates,1);
});
test("denied write, outsider, cancelled battle do not invent result or use elevated fallback",async()=>{
 reset({...waiting,guest_id:"guest-a",status:"active"});state.deny=true;await assert.rejects(finish("host",12,4),/nicht bestätigt/);assert.equal(state.rows[0].status,"active");assert.equal(state.updates,0);
 await assert.rejects(finish("outsider",12,4),/Kein Teilnehmer/);state.deny=false;state.onUpdate=row=>{row.status="cancelled"};await assert.rejects(finish("host",12,4),/nicht bestätigt/);assert.equal(state.updates,0);
});
`,resolveDir:process.cwd(),loader:"ts"},bundle:true,format:"esm",platform:"node",alias:{"@tanstack/react-start":path.resolve("server.ts"),"@/integrations/supabase/auth-middleware":path.resolve("auth.ts"),"@/integrations/supabase/client.server":path.resolve("db.ts")},plugins:[{name:"mock-push",setup(build){build.onResolve({filter:/^\.\/push-notifications\.server$/},()=>({path:path.resolve("db.ts")}))}}],outfile:"test.mjs"});
await import(path.resolve("test.mjs"));
