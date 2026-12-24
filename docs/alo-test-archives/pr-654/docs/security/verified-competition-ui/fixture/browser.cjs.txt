const assert=require("node:assert/strict");const path=require("node:path");
const esbuild=require("../../../neonhain-theme9-room/node_modules/esbuild");
const chrome=require("../../../neon-qa-tools/node_modules/@sparticuz/chromium/build/index.js");
const {chromium:pw}=require("/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright");
(async()=>{
 await esbuild.build({stdin:{contents:`
 import React from "react";import {createRoot} from "react-dom/client";
 import {Route as Season} from "../candidate/season";import {Route as Leaderboard} from "../candidate/leaderboard";
 const Component=new URLSearchParams(location.search).has("season")?Season.component:Leaderboard.component;
 createRoot(document.getElementById("root")).render(<Component/>);
 `,resolveDir:process.cwd(),loader:"tsx"},bundle:true,jsx:"automatic",alias:{"@tanstack/react-router":path.resolve("router.ts"),"@/integrations/supabase/client":path.resolve("mock.ts"),"@/components/AloHomeLink":path.resolve("home.tsx"),"@/components/ShareCard":path.resolve("share.tsx"),"@":process.cwd()},nodePaths:[path.resolve("../../../alo-a091-dock/qa/node_modules")],outfile:"bundle.js"});
 const browser=await pw.launch({executablePath:await chrome.default.executablePath(),args:chrome.default.args,headless:true});
 const html='<html lang="de" style="color-scheme:dark"><head><style>*{box-sizing:border-box}body{margin:0;background:#000;color:white;font:16px/1.5 system-ui}main{max-width:768px;margin:auto;padding:16px;min-height:100vh}a,button{color:inherit}button{background:#242424;border:0;padding:8px;border-radius:20px;font:inherit;cursor:pointer}h1,p{margin:0 0 8px}summary{cursor:pointer}details{margin:12px 0;padding:12px;background:#121212;border-radius:12px}ul,ol{padding:0;list-style:none}li{min-width:0}svg{width:24px;height:24px}.flex{display:flex}.min-w-0{min-width:0}.flex-1{flex:1}.gap-4{gap:16px}.gap-3{gap:12px}.text-xs{font-size:12px}.text-sm{font-size:14px}.text-lg{font-size:18px}.text-muted-foreground{color:#aaa}.truncate{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.sport-only{display:none}</style></head><body><div id="root"></div></body></html>';
 try {for(const width of [320,390,1024]){
 const page=await browser.newPage({viewport:{width,height:844}});let errors=[];page.on("pageerror",e=>errors.push(e.message));await page.route("http://competition.invalid/**",route=>route.fulfill({contentType:"text/html",body:html}));
 const open=async query=>{await page.goto("http://competition.invalid/?"+query);await page.addScriptTag({path:"bundle.js"});await page.addStyleTag({path:"bundle.css"});await page.locator("main h1").waitFor();};
 const expand=async summary=>{await page.locator("summary").filter({hasText:summary}).click()};
 await open("season");await page.getByText("20 bestätigte Punkte · Platz 3",{exact:false}).waitFor();await expand("Bisheriger eigener Saisonstand");
 await page.getByText(/3100 frühere Punkte/).waitFor();await expand("Geprüfte Saison-Rangliste");assert.equal(await page.getByText("999999",{exact:true}).count(),0);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.screenshot({path:"season-"+width+".png"});
 const requests=await page.evaluate(()=>window.queries);assert.equal(requests.filter(q=>q.table==="season_scores").length,1);assert.equal(requests.find(q=>q.table==="season_scores").single,true);
 await open("season&fail");await page.getByRole("alert").waitFor();await expand("Bisheriger eigener Saisonstand");await page.getByText(/3100 frühere Punkte/).waitFor();assert.equal(await page.getByText(/bestätigte Punkte · Platz/).count(),0);assert.equal(await page.getByText("Geprüftes Saison-Podium").count(),0);
 await open("season&outside");await page.getByText(/20 bestätigte Punkte · Außerhalb der Top 50/).waitFor();
 await open("season&guest");await page.getByText(/Rang nur mit Konto/).waitFor();assert.equal(await page.getByText("Geprüftes Saison-Podium").count(),0);
 await open("");await page.locator(".alo-rank-results").getByText("Test Freund",{exact:true}).waitFor();assert.equal(await page.getByText("Test Vorjahr",{exact:false}).count(),0);assert.equal(await page.getByText("#3",{exact:true}).isVisible(),true);assert.equal(await page.getByText(/999999/).count(),0);
 let rows=await page.locator(".alo-rank-results li .alo-rank-name strong").allTextContents();assert.deepEqual(rows,["Test Freund","Test Andere","Test Ich · Du"]);
 await page.getByRole("button",{name:"Freunde"}).click();await page.getByText("#2",{exact:true}).waitFor();rows=await page.locator(".alo-rank-results li .alo-rank-name strong").allTextContents();assert.deepEqual(rows,["Test Freund","Test Ich · Du"]);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:"ranking-"+width+".png"});
 await open("fail");await page.getByText(/Keine unbestätigte Ersatzwertung/).waitFor();assert.equal(await page.locator(".alo-rank-results li").count(),0);assert.equal((await page.evaluate(()=>window.queries)).some(q=>q.table==="season_scores"||q.table==="public_profiles"),false);
 await open("empty");await page.getByText("Noch keine bestätigten Einträge.").waitFor();await open("inactive");await page.getByText("Gerade läuft keine Saison.").waitFor();await open("guest");await page.getByText("Melde dich mit einem Konto an, um die geprüfte Rangliste zu sehen.").waitFor();assert.equal((await page.evaluate(()=>window.queries)).some(q=>q.table==="verified_season_scores"),false);
 assert.deepEqual(errors,[]);await page.close();console.log(width+": exact season + leaderboard route fixture: legacy private, no fallback on failure, verified score outside top 50, deterministic ties, friends, guest, inactive/empty, no overflow");
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1;});
