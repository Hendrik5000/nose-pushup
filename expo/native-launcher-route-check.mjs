import assert from "node:assert/strict";
import {
  createLauncherRouteReceiver,
  nativeLauncherPage,
  launcherIntentCurrent,
  launcherNavigationMode,
} from "./native-launcher-route.js";

const url = (id) => "app.lovable.nosypushup://shortcut/" + id;
assert.equal(nativeLauncherPage(url("mira")), "Mira");
assert.equal(nativeLauncherPage(url("nexus")), "Nexus");
assert.equal(nativeLauncherPage(url("training")), "Training");
assert.equal(nativeLauncherPage(url("tools")), "Werkzeuge");
for (const invalid of [
  undefined,
  null,
  {},
  url("settings"),
  url("nexus") + "?account=fremd",
  url("mira") + "#send",
  url("nexus") + "/",
  url("%6eexus"),
  "https://alo-web.lovable.app/shortcut/nexus",
  "app.lovable.nosypushup://oauth?code=secret",
  "app.lovable.nosypushup.emulator://shortcut/nexus",
  url("__proto__"),
  url("constructor"),
])
  assert.equal(nativeLauncherPage(invalid), null);

let currentOwner = "a",
  epoch = 1;
const capture = () => {
  const owner = currentOwner,
    issued = epoch;
  return { owner, epoch: issued, current: () => owner === currentOwner && issued === epoch };
};
const first = capture(),
  seen = [];
const receiver = createLauncherRouteReceiver((intent) => seen.push(intent));
receiver.initial(url("nexus"));
assert.equal(seen.length, 0);
receiver.account(first);
assert.deepEqual(seen[0], { id: 1, page: "Nexus", owner: "a", epoch: 1, warm: false });
assert(launcherIntentCurrent(seen[0], first));
receiver.initial(url("training"));
receiver.account(first);
assert.equal(seen.length, 1);
receiver.warm(url("tools"));
assert.deepEqual(seen[1], { id: 2, page: "Werkzeuge", owner: "a", epoch: 1, warm: true });
currentOwner = "b";
epoch++;
receiver.warm(url("training"));
assert.equal(seen.length, 2, "stale lease before React re-render cannot navigate");
receiver.account(capture());
assert.equal(seen[2], null);
assert(!launcherIntentCurrent(seen[1], capture()));
receiver.warm(url("training"));
assert.equal(seen[3].owner, "b");
currentOwner = "a";
epoch++;
receiver.account(capture());
assert(!launcherIntentCurrent(seen[0], capture()), "A -> B -> A cannot reuse old route");
receiver.close();
receiver.warm(url("mira"));
assert.equal(seen.length, 5);

const signedOut = [];
const signedOutReceiver = createLauncherRouteReceiver((x) => signedOut.push(x));
signedOutReceiver.initial(url("tools"));
signedOutReceiver.account(null);
signedOutReceiver.warm(url("nexus"));
signedOutReceiver.account(capture());
assert.deepEqual(signedOut, [null], "no shortcut retained through login");

const race = [];
const late = createLauncherRouteReceiver((x) => race.push(x));
late.account(capture());
late.warm(url("nexus"));
late.initial(url("tools"));
assert.deepEqual(
  race.map((x) => x.page),
  ["Nexus"],
  "warm intent supersedes late initial result",
);
const changed = [];
const afterSwitch = createLauncherRouteReceiver((x) => changed.push(x));
afterSwitch.account(capture());
currentOwner = "c";
epoch++;
afterSwitch.account(capture());
afterSwitch.initial(url("tools"));
assert.deepEqual(changed, [null], "late initial after account switch rejected");

const base = { current: "Mira", target: "Training", draft: false, busy: false, warm: true };
assert.equal(launcherNavigationMode(base), "open");
assert.equal(launcherNavigationMode({ ...base, draft: true }), "blocked");
assert.equal(launcherNavigationMode({ ...base, busy: true }), "blocked");
assert.equal(launcherNavigationMode({ ...base, current: "Nexus" }), "confirm");
assert.equal(launcherNavigationMode({ ...base, current: "Nexus", warm: false }), "open");
assert.equal(launcherNavigationMode({ ...base, current: "Training", busy: true }), "same");
console.log(
  "Native shortcut allowlist, hydration, stale account, login, warm race and navigation guards passed",
);

// Exercise the actual inbound adapter body with a delayed synthetic Linking
// event. No Android bridge or network is called from this test.
const { readFile } = await import("node:fs/promises");
const bindingSource = await readFile(
  new URL("./native-launcher-linking.js", import.meta.url),
  "utf8",
);
const source = bindingSource
  .replace('import { Linking } from "react-native";', "")
  .replace("export function subscribeLauncherLinks", "function subscribeLauncherLinks");
let listener,
  removed = 0,
  finishInitial;
const binding = {
  addEventListener(event, callback) {
    assert.equal(event, "url");
    listener = callback;
    return {
      remove() {
        removed++;
      },
    };
  },
  getInitialURL() {
    return new Promise((resolve) => {
      finishInitial = resolve;
    });
  },
};
const subscribe = new Function("Linking", source + "\nreturn subscribeLauncherLinks;")(binding);
const calls = [];
const stop = subscribe({
  warm: (value) => calls.push(["warm", value]),
  initial: (value) => calls.push(["cold", value]),
});
await Promise.resolve();
listener({ url: url("nexus") });
finishInitial(url("mira"));
await new Promise((resolve) => setImmediate(resolve));
assert.deepEqual(calls, [
  ["warm", url("nexus")],
  ["cold", url("mira")],
]);
stop();
listener({ url: url("training") });
assert.equal(removed, 1);
assert.equal(calls.length, 2);
const second = subscribe({
  warm: (value) => calls.push(["warm", value]),
  initial: (value) => calls.push(["cold", value]),
});
await Promise.resolve();
second();
finishInitial(url("tools"));
await new Promise((resolve) => setImmediate(resolve));
assert.equal(calls.length, 2, "stopped subscription ignores late cold intent");
assert.equal(removed, 2);
console.log("Actual incoming-only adapter subscription and cancellation passed");

// Exercise the exact Shell effect and its delayed confirmation, not a second
// implementation of the handler. Hook state and UI are synthetic.
const indexSource = await readFile(new URL("./index.js", import.meta.url), "utf8");
const firstAnchor = "  const lastLauncher = useRef(0);";
const endAnchor = "  function draftFromSpotlight(query, source) {";
assert.equal(indexSource.split(firstAnchor).length, 2);
assert.equal(indexSource.split(endAnchor).length, 2);
const effectSource = indexSource.slice(
  indexSource.indexOf(firstAnchor),
  indexSource.indexOf(endAnchor),
);
const buildHarness = new Function(
  "launcherIntentCurrent",
  "launcherNavigationMode",
  `let refs=[], effects=[], ix=0, calls=[], alerts=[], routeNow={current:"Mira"}, promptRef={current:""};
  const sending={current:false},request={current:null},liveSpeech={current:null},dictation={current:null},spokenRequest={current:null};
  const useRef=(value)=>refs[ix++]??(refs[ix-1]={current:value});
  const useEffect=(fn)=>effects.push(fn);
  const Alert={alert:(...args)=>alerts.push(args)};
  return {calls, alerts, routeNow, promptRef, render(props) {
    ix=0; effects=[];
    const {launcherIntent,spotlightAccount,busy=false,draft="",talk=false,listening=false,reading=null,picker=null,quote=null}=props;
    const page=routeNow.current,go=(next)=>{calls.push(next);routeNow.current=next;};
    ${effectSource}
    for(const run of effects) run();
  }};`,
);
const shell = buildHarness(launcherIntentCurrent, launcherNavigationMode);
const account = capture();
const routeIntent = (id, page, warm) => ({
  id,
  page,
  warm,
  owner: account.owner,
  epoch: account.epoch,
});
shell.render({ launcherIntent: routeIntent(1, "Nexus", false), spotlightAccount: account });
assert.deepEqual(shell.calls, ["Nexus"]);
shell.render({ launcherIntent: routeIntent(2, "Training", true), spotlightAccount: account });
assert.equal(shell.alerts.length, 1);
assert.deepEqual(shell.calls, ["Nexus"], "warm shortcut from another view requires confirmation");
shell.alerts[0][2][1].onPress();
assert.deepEqual(shell.calls, ["Nexus", "Training"]);
shell.render({ launcherIntent: routeIntent(3, "Mira", true), spotlightAccount: account });
assert.equal(shell.alerts.length, 2);
shell.promptRef.current = "unfinished";
shell.alerts[1][2][1].onPress();
assert.deepEqual(shell.calls, ["Nexus", "Training"], "late confirmation respects a new draft");
shell.promptRef.current = "";
shell.render({ launcherIntent: routeIntent(4, "Mira", true), spotlightAccount: account });
currentOwner = "fremd";
epoch++;
shell.alerts[2][2][1].onPress();
assert.deepEqual(shell.calls, ["Nexus", "Training"], "late confirmation cannot cross accounts");
console.log("Actual Shell shortcut routing and delayed-confirmation guards passed");
