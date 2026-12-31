import { test } from "node:test";
import assert from "node:assert/strict";
import { NEONHAIN_FACE_DEFAULT, parseNeonhainFace } from "../src/lib/neonhain-face.ts";
import {
  neonhainSaveReply,
  normalizeNeonhainSave,
  parseNeonhainExport,
  readNeonhainSlot,
  writeNeonhainSlot,
} from "../src/lib/neonhain-local-saves.ts";

function file(score = 10) {
  return {
    version: 1,
    score,
    checkpoints: 2,
    balance: 250,
    active: {
      model: "kaito",
      color: "#125555",
      original: "#125555",
      fuel: 80,
      damage: 5,
      visual: { paint: "stock", rim: "bronze", seat: "sand", body: "sport" },
    },
    activeBay: -1,
    garage: [null, null, null],
    tuning: [["kaito", "track"]],
    receipts: ["wellen:meal"],
  };
}
test("Neonhain-Speicherplätze sind pro Konto getrennt; Import überschreibt nur seinen Platz", () => {
  const data = new Map<string, string>();
  const store = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (k: string, v: string) => data.set(k, v),
  };
  assert.ok(writeNeonhainSlot(store, "user-a", 0, file(100)));
  assert.ok(writeNeonhainSlot(store, "user-a", 1, file(200)));
  assert.equal(readNeonhainSlot(store, "user-b", 0), null);
  const input = parseNeonhainExport(JSON.stringify(file(150)));
  assert.ok(input && writeNeonhainSlot(store, "user-a", 0, input));
  assert.equal(readNeonhainSlot(store, "user-a", 0)?.game.score, 150);
  assert.equal(readNeonhainSlot(store, "user-a", 1)?.game.score, 200);
  assert.equal(writeNeonhainSlot(store, "user-a", 0, { ...file(), version: 2 }), false);
  assert.equal(readNeonhainSlot(store, "user-a", 0)?.game.score, 150);
});
test("Neonhain exportiert keine Fremdfelder und nimmt keine ungeprüften Modelle oder Antworten an", () => {
  assert.equal(
    normalizeNeonhainSave({ ...file(), garage: [null, null, { model: "constructor" }] }),
    null,
  );
  assert.equal(
    normalizeNeonhainSave({ ...file(), receipts: ["wellen:meal", "wellen:meal"] }),
    null,
  );
  assert.equal(parseNeonhainExport(" ".repeat(20_000)), null);
  const normalized = normalizeNeonhainSave({ ...file(), privateField: "not kept" });
  assert.ok(normalized && !("privateField" in normalized));
  const frame = {} as Window;
  const data = {
    type: "alo:neonhain:save-reply:v1",
    token: "verified",
    action: "capture",
    ok: true,
    game: file(),
  };
  assert.equal(
    neonhainSaveReply({ origin: "null", source: {} as Window, data }, frame, "verified", "capture"),
    null,
  );
  assert.equal(
    neonhainSaveReply(
      { origin: "https://other.invalid", source: frame, data },
      frame,
      "verified",
      "capture",
    ),
    null,
  );
  assert.equal(
    neonhainSaveReply({ origin: "null", source: frame, data }, frame, "stale", "capture"),
    null,
  );
  assert.equal(
    neonhainSaveReply({ origin: "null", source: frame, data }, frame, "verified", "capture")?.game
      ?.score,
    10,
  );
});

test("optional face is saved per account, old saves remain valid and photos are never retained", () => {
  const values = new Map<string, string>();
  const store = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  };
  const face = { ...NEONHAIN_FACE_DEFAULT, nose: 118, eyes: 83 };
  assert.deepEqual(normalizeNeonhainSave(file()), file());
  assert.equal(parseNeonhainFace({ ...face, nose: Infinity }), null);
  assert.equal(parseNeonhainFace({ ...face, skin: "url(evil)" }), null);
  assert.equal(normalizeNeonhainSave({ ...file(), face: { ...face, jaw: 900 } }), null);
  assert.ok(
    writeNeonhainSlot(store, "user-a", 0, { ...file(), face: { ...face, photo: "secret" } }),
  );
  assert.deepEqual(readNeonhainSlot(store, "user-a", 0)?.game.face, face);
  assert.equal(readNeonhainSlot(store, "user-b", 0), null);
  assert.ok([...values.values()].every((text) => !text.includes("secret")));
});

test("the four new road models are preserved in active car, garage bay, tuning and export", () => {
  for (const model of ["porscheTaycan", "porscheCayenne", "mercedesC", "mercedesG"]) {
    const snapshot = file();
    const car = { ...snapshot.active, model };
    const game = {
      ...snapshot,
      active: car,
      garage: [car, null, null],
      activeBay: 0,
      tuning: [[model, "track"]],
    };
    const normalized = normalizeNeonhainSave(game);
    assert.deepEqual(normalized, game);
    assert.deepEqual(parseNeonhainExport(JSON.stringify(game)), game);
  }
  assert.equal(
    normalizeNeonhainSave({ ...file(), active: { ...file().active, model: "fake" } }),
    null,
  );
});

const street = () => ({
  look: "kai",
  outfit: "red",
  outfits: ["kai", "lina", "red"],
  cash: 1200,
  armor: 50,
  contraband: 3,
  weapons: [
    ["pistol", 15, 40],
    ["bat", 0, 0],
  ],
  pets: ["beagle"],
  pet: "beagle",
});
test("Neonhain sichert Geld, Kleidung, Ausrüstung und Hund, alte Stände bleiben gültig", () => {
  const saved = normalizeNeonhainSave({ ...file(), street: { ...street(), secret: "x" } });
  assert.deepEqual(saved?.street, street());
  assert.equal(normalizeNeonhainSave(file())?.street, undefined);
  for (const broken of [
    { look: "constructor" },
    { outfit: "suit" },
    { outfits: ["kai", "kai", "red"] },
    { cash: -1 },
    { cash: 1.5 },
    { armor: 101 },
    { contraband: 1000 },
    { weapons: [["pistol", 16, 0]] },
    {
      weapons: [
        ["bat", 0, 0],
        ["bat", 0, 0],
      ],
    },
    { weapons: [["toString", 0, 0]] },
    { pet: "shepherd" },
    { pets: ["cat"], pet: null },
  ])
    assert.equal(
      normalizeNeonhainSave({ ...file(), street: { ...street(), ...broken } }),
      null,
      JSON.stringify(broken),
    );
});

import {
  INITIAL_RESTORE_GATE_READY,
  INITIAL_RESTORE_GATE_RELEASE,
  RESTORE_TIMEOUT_MS,
  vectorSession,
  type AutoStatus,
} from "../src/lib/neonhain-autosave.ts";

function simulation(owner: string, data = new Map<string, string>()) {
  const requests: { action: string; token: string; game?: ReturnType<typeof file> }[] = [];
  const releases: string[] = [];
  const frame = {
    postMessage: (command: (typeof requests)[number] & { type: string }) => {
      if (command.type === INITIAL_RESTORE_GATE_RELEASE) releases.push(command.type);
      else requests.push(command);
    },
  } as unknown as Window;
  let failed = false;
  let status: AutoStatus | undefined;
  const store = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => data.set(k, v),
  };
  const session = vectorSession(owner, frame, store, (state) => {
    failed = state.error;
    status = state;
  });
  const send = (payload: unknown, source = frame) =>
    session.receive({ source, origin: "null", data: payload } as MessageEvent);
  const screen = (screen: string) => send({ type: "alo:neonhain:screen:v1", screen });
  const reply = (score: number, ok = true, source = frame) =>
    send({ ...requests.at(-1), type: "alo:neonhain:save-reply:v1", game: file(score), ok }, source);
  return {
    frame,
    requests,
    session,
    screen,
    reply,
    data,
    store,
    releases,
    send,
    failed: () => failed,
    status: () => status,
  };
}
function timers(t: import("node:test").TestContext) {
  const old = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { setTimeout, clearTimeout },
  });
  t.after(() => {
    if (old) Object.defineProperty(globalThis, "window", old);
    else Reflect.deleteProperty(globalThis, "window");
  });
}
test("automatic saves survive re-entry and leave all three manual slots and other accounts alone", async (t) => {
  timers(t);
  const a = simulation("alpha");
  for (const slot of [0, 1, 2] as const) writeNeonhainSlot(a.store, "alpha", slot, file(20 + slot));
  a.screen("intro");
  a.session.tick();
  assert.equal(a.requests.length, 0);
  a.screen("playing");
  a.reply(123, true, {} as Window);
  assert.equal(a.data.size, 3);
  a.reply(123);
  a.session.tick();
  a.reply(234);
  a.screen("paused");
  a.reply(345);
  const count = a.requests.length;
  a.session.tick();
  assert.equal(a.requests.length, count);
  const leaving = a.session.leave();
  a.reply(456);
  assert.equal(await leaving, true);
  a.session.dispose();
  const b = simulation("beta", a.data);
  b.screen("intro");
  assert.equal(b.requests.length, 0);
  const restored = simulation("alpha", a.data);
  restored.screen("intro");
  assert.equal(restored.requests[0].action, "restore");
  assert.equal(restored.requests[0].game?.score, 456);
  restored.reply(0);
  assert.equal(restored.failed(), false);
  for (const slot of [0, 1, 2] as const)
    assert.equal(readNeonhainSlot(a.store, "alpha", slot)?.game.score, 20 + slot);
});
test("a stale tab or failed restore cannot overwrite the last good automatic save", async (t) => {
  timers(t);
  const a = simulation("alpha");
  a.screen("playing");
  a.reply(12);
  const b = simulation("alpha", a.data);
  b.screen("intro");
  b.reply(0, false);
  b.screen("playing");
  assert.equal(await b.session.leave(), false);
  const key = [...a.data.keys()][0];
  a.data.set(key, "newer");
  const leaving = a.session.leave();
  a.reply(123);
  assert.equal(await leaving, false);
  assert.equal(a.failed(), true);
  assert.equal(a.data.get(key), "newer");
  const corrupt = simulation("alpha", a.data);
  corrupt.screen("intro");
  corrupt.screen("playing");
  assert.equal(corrupt.requests.length, 0);
});
test("exit waits for a fresh capture and ignores replies after teardown", async (t) => {
  timers(t);
  const a = simulation("alpha");
  a.screen("playing");
  a.session.tick();
  assert.equal(a.requests.length, 1);
  const leaving = a.session.leave();
  a.reply(1);
  await Promise.resolve();
  assert.equal(a.requests.length, 2);
  a.reply(2);
  assert.equal(await leaving, true);
  a.session.tick();
  a.session.dispose();
  a.reply(999);
  assert.equal(JSON.parse([...a.data.values()][0]).game.score, 2);
});
test("storage failure or missing acknowledgement never confirms a save", async (t) => {
  timers(t);
  const a = simulation("alpha");
  a.store.setItem = () => {
    throw Error("quota");
  };
  a.screen("playing");
  a.reply(123);
  assert.equal(a.failed(), true);
  const result = a.session.leave();
  assert.equal(await result, false);
  a.reply(77);
  assert.equal(a.data.size, 0);
});
test("campaign checkpoint survives a paused decision and strips extra data", async (t) => {
  timers(t);
  const a = simulation("alpha");
  const saga = { step: 15, route: 10, leg: 2, side: Array(10).fill(0), choices: "", ending: 0 };
  const game = normalizeNeonhainSave({ ...file(), saga: { ...saga, ignored: "x" } });
  assert.deepEqual(game?.saga, { ...saga, beat: 0, elapsed: 0 });
  assert.equal(normalizeNeonhainSave({ ...file(), saga: { ...saga, step: 84 } }), null);
  assert.equal(normalizeNeonhainSave({ ...file(), saga: { ...saga, side: [99] } }), null);
  a.screen("paused");
  const source = a.frame;
  a.session.receive({
    source,
    origin: "null",
    data: { type: "alo:neonhain:checkpoint:v1" },
  } as MessageEvent);
  a.reply(30);
  await Promise.resolve();
  assert.equal(a.requests.length, 2);
  a.session.receive({
    source,
    origin: "null",
    data: { ...a.requests[1], type: "alo:neonhain:save-reply:v1", ok: true, game },
  } as MessageEvent);
  const resumed = simulation("alpha", a.data);
  resumed.screen("intro");
  assert.deepEqual(normalizeNeonhainSave(resumed.requests[0].game)?.saga, game?.saga);
  resumed.reply(0);
});

test("initial restore waits for the real acknowledgement and tolerates a slow mobile frame", async (t) => {
  timers(t);
  const a = simulation("alpha");
  a.screen("playing");
  a.reply(123);
  a.session.dispose();
  const original = a.data.get("alo:neonhain:auto:v1:alpha");
  t.mock.timers.enable({ apis: ["setTimeout"] });
  // Install mocked timers after the helper so the session sees their deterministic clock.
  Object.assign(window, { setTimeout, clearTimeout });
  const b = simulation("alpha", a.data);
  b.send({ type: INITIAL_RESTORE_GATE_READY }, {} as Window);
  assert.equal(b.requests.length, 0);
  b.send({ type: INITIAL_RESTORE_GATE_READY });
  assert.equal(b.requests[0].action, "restore");
  assert.equal(b.status()?.restoring, true);
  assert.equal(b.releases.length, 0);
  b.screen("intro");
  assert.equal(b.requests.length, 1, "duplicate intro cannot restart the restore");
  t.mock.timers.tick(5_000);
  assert.equal(b.releases.length, 0, "a slow frame still has time to acknowledge");
  assert.equal(b.status()?.error, false);
  b.reply(0, true, {} as Window);
  assert.equal(b.releases.length, 0, "another frame cannot release the gate");
  b.reply(0);
  assert.equal(b.releases.length, 1);
  assert.equal(b.status()?.restoring, undefined);
  assert.equal(b.status()?.error, false);
  assert.equal(a.data.get("alo:neonhain:auto:v1:alpha"), original);
  b.screen("playing");
  b.reply(456);
  assert.equal(JSON.parse(a.data.get("alo:neonhain:auto:v1:alpha")!).game.score, 456);
  b.session.dispose();
});

test("restore timeout releases the menu without overwriting the protected save", async (t) => {
  timers(t);
  const a = simulation("alpha");
  a.screen("playing");
  a.reply(123);
  a.session.dispose();
  const original = a.data.get("alo:neonhain:auto:v1:alpha");
  t.mock.timers.enable({ apis: ["setTimeout"] });
  Object.assign(window, { setTimeout, clearTimeout });
  const b = simulation("alpha", a.data);
  b.screen("intro");
  t.mock.timers.tick(RESTORE_TIMEOUT_MS);
  assert.equal(b.status()?.restoreFailed, true);
  assert.equal(b.status()?.error, true);
  assert.equal(b.releases.length, 1);
  b.reply(0);
  b.screen("playing");
  assert.equal(await b.session.leave(), false);
  assert.equal(b.requests.length, 1, "no automatic capture may follow a failed restoration");
  assert.equal(a.data.get("alo:neonhain:auto:v1:alpha"), original);
  b.session.dispose();
});

test("no previous save releases the gate immediately and a repeated readiness signal is safe", (t) => {
  timers(t);
  const a = simulation("alpha");
  a.screen("intro");
  assert.equal(a.releases.length, 1);
  assert.equal(a.requests.length, 0);
  a.send({ type: INITIAL_RESTORE_GATE_READY });
  assert.equal(a.releases.length, 2);
  assert.equal(a.requests.length, 0);
  a.session.dispose();
});
