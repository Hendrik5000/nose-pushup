import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { ClubLeagueConsent, type ConsentPort, type ConsentState } from "./ClubLeagueConsent";
import "./club-consent.css";
const values: Record<string, ConsentState> = {
  a: { owner: true, clubPublic: false, activityPublic: false },
  b: { owner: false, clubPublic: false, activityPublic: false },
};
let delayed = false;
let fail = false;
let release: (() => void) | null = null;
let calls = 0;
const port: ConsentPort = {
  read: async (account) => ({...values[account]}),
  write: async (account, _club, kind, value) => {
    calls++;
    if (delayed) await new Promise<void>(r => { release = r; });
    if (fail) throw new Error("synthetic transport failure");
    if (kind === "club") values[account].clubPublic = value;
    else values[account].activityPublic = value;
  },
};
Object.assign(window, {fixture: {calls:()=>calls, delay:()=>{delayed=true;}, fail:()=>{fail=true;}, release:()=>{release?.();delayed=false;}}});
function App() {
  const [account,setAccount] = useState("a");
  return <><button id="switch" onClick={()=>setAccount("b")}>Testkonto B</button><ClubLeagueConsent accountId={account} clubId="fixture-club" port={port}/></>;
}
createRoot(document.getElementById("root")!).render(<App/>);
