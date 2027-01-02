import assert from "node:assert/strict";
import {
  createIncomingShareReceiver,
  incomingShareCurrent,
  validIncomingText,
} from "./native-incoming-share.js";

for (const v of ["", " ", "a".repeat(2001), "x\u0000", "hi\u202e", "x\u2066", {}, null])
  assert(!validIncomingText(v));
assert(validIncomingText("https://example.invalid\nhello\tworld"));
let owner = "a",
  epoch = 1,
  sequence = 0,
  armed = null,
  offered = null;
const capture = () => {
  const who = owner,
    generation = epoch;
  return { owner: who, epoch: generation, current: () => who === owner && generation === epoch };
};
const calls = [];
const token = () => "00000000-0000-4000-8000-" + String(++sequence).padStart(12, "0");
const bridge = {
  async armShare(id) {
    calls.push(["arm", id]);
    armed = id;
    offered = null;
    return true;
  },
  async disarmShare(id) {
    calls.push(["disarm", id]);
    if (armed === id) {
      armed = null;
      offered = null;
    }
  },
  async takeShare(id) {
    if (armed !== id) return null;
    const item = offered;
    offered = null;
    return item;
  },
};
const shown = [];
const receiver = createIncomingShareReceiver(bridge, token, (value) => shown.push(value), false);
await receiver.account(null);
assert(!armed);
await receiver.account(capture());
const first = armed;
assert(first);
offered = "https://example.invalid/untrusted";
assert.equal(shown.length, 0);
await receiver.foreground();
const record = shown.at(-1);
assert(receiver.isCurrent(record));
assert(incomingShareCurrent(record, capture()));
assert.equal(record.text, "https://example.invalid/untrusted");
await receiver.account(capture()); // refresh same owner, same lease
assert.equal(armed, first);
assert.equal(shown.length, 1);
receiver.background();
assert.equal(shown.at(-1), null);
assert(!receiver.isCurrent(record));
offered = "pending-before-switch";
owner = "b";
epoch++;
await receiver.account(capture());
assert.notEqual(armed, first);
assert.equal(offered, null);
await receiver.foreground();
assert.equal(shown.at(-1), null);
owner = "a";
epoch++;
await receiver.account(capture());
assert.notEqual(armed, first);
assert(!receiver.isCurrent(record));
offered = "new exact owner";
await receiver.foreground();
const second = shown.at(-1);
assert(receiver.isCurrent(second));
assert(!receiver.dismiss(record));
assert(receiver.dismiss(second));
assert.equal(shown.at(-1), null);
owner = null;
epoch++;
await receiver.account(null);
assert.equal(armed, null);
await receiver.close();

let release,
  started = false;
owner = "c";
epoch++;
const late = [];
const delayed = {
  ...bridge,
  takeShare: () => {
    started = true;
    return new Promise((r) => {
      release = r;
    });
  },
};
const race = createIncomingShareReceiver(delayed, token, (v) => late.push(v), true);
const pending = race.account(capture());
await new Promise((r) => setImmediate(r));
assert(started);
owner = "d";
epoch++;
const switchOwner = race.account(capture());
release("private earlier account");
await pending;
await new Promise((r) => setImmediate(r));
release(null);
await switchOwner;
assert.deepEqual(late, []);
await race.close();
let resume;
const foregroundRace = createIncomingShareReceiver(
  {
    ...bridge,
    takeShare: () =>
      new Promise((resolve) => {
        resume = resolve;
      }),
  },
  token,
  (value) => late.push(value),
  true,
);
const initialRead = foregroundRace.account(capture());
await new Promise((r) => setImmediate(r));
foregroundRace.background();
const nextRead = foregroundRace.foreground();
resume("stale previous foreground");
await initialRead;
await new Promise((r) => setImmediate(r));
resume(null);
await nextRead;
assert.deepEqual(late, []);
await foregroundRace.close();
const disabled = createIncomingShareReceiver(
  null,
  () => {
    throw Error("unsupported");
  },
  () => {
    throw Error("no preview");
  },
);
await disabled.account(capture());
await disabled.foreground();
await disabled.close();
console.log(
  "Incoming share: native lease, warm-only account, background clear, A-B-A, stale result, cancel and no-op review confirmed",
);

// Exercise the actual App auth/AppState receiver wiring, not a duplicate gate.
const { readFile } = await import("node:fs/promises");
const indexSource = await readFile(new URL("./index.js", import.meta.url), "utf8");
const appStart = "function App() {";
const appEnd = "  const spotlightAccount = session && accountScope.capture(session.user.id);";
assert.equal(indexSource.split(appStart).length, 2);
assert.equal(indexSource.split(appEnd).length, 2);
const body = indexSource.slice(
  indexSource.indexOf(appStart) + appStart.length,
  indexSource.indexOf(appEnd),
);
let authEvent,
  stateEvent,
  cleanup,
  stateOwner = null,
  stateEpoch = 0;
const wired = [];
const appShare = {
  account: (lease) => wired.push(["account", lease?.owner ?? null, lease?.epoch ?? null]),
  foreground: () => wired.push(["foreground"]),
  background: () => wired.push(["background"]),
  close: () => wired.push(["close"]),
};
const invoke = new Function(
  "bindings",
  `
 const {useState,useRef,useEffect,createSpotlightAccountScope,createLauncherRouteReceiver,
  subscribeLauncherLinks,createIncomingShareReceiver,nativeIncomingShareBridge,randomUUID,AppState,db}=bindings;
 ${body}
`,
);
invoke({
  useState: (init) => [init, () => {}],
  useRef: (current) => ({ current }),
  useEffect: (fn) => {
    cleanup = fn();
  },
  createSpotlightAccountScope: () => ({
    update(value) {
      if (value !== stateOwner) {
        stateOwner = value;
        stateEpoch++;
      }
    },
    capture(value) {
      const generation = stateEpoch;
      return {
        owner: value,
        epoch: generation,
        current: () => stateOwner === value && stateEpoch === generation,
      };
    },
  }),
  createLauncherRouteReceiver: () => ({ account() {}, close() {} }),
  subscribeLauncherLinks: () => () => {},
  createIncomingShareReceiver: (_bridge, _factory, _deliver, active) => {
    assert.equal(active, true);
    return appShare;
  },
  nativeIncomingShareBridge: () => null,
  randomUUID: token,
  AppState: {
    currentState: "active",
    addEventListener: (_event, fn) => {
      stateEvent = fn;
      return { remove() {} };
    },
  },
  db: {
    auth: {
      onAuthStateChange: (fn) => {
        authEvent = fn;
        return { data: { subscription: { unsubscribe() {} } } };
      },
      startAutoRefresh() {},
      stopAutoRefresh() {},
    },
  },
});
authEvent("SIGNED_IN", { user: { id: "guest", is_anonymous: true } });
authEvent("SIGNED_IN", { user: { id: "user", is_anonymous: false } });
authEvent("SIGNED_IN", { user: { id: "unverified" } });
authEvent("SIGNED_OUT", null);
stateEvent("active");
stateEvent("background");
cleanup();
assert.deepEqual(wired, [
  ["account", null, null],
  ["account", "user", 2],
  ["account", null, null],
  ["account", null, null],
  ["foreground"],
  ["background"],
  ["close"],
]);
console.log(
  "Actual App bridge only arms explicitly non-anonymous accounts; AppState and cleanup wired",
);
