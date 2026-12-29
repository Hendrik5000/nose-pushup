import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { listAlo, putAlo, setAloOwner } from "../src/lib/alo-store";
import {
  readRoutines,
  runDueRoutines,
  saveRoutines,
  undoLastRun,
  type Routine,
} from "../src/lib/alo-routines";
import {
  challengeProgress,
  readGameChallenges,
  saveGameChallenges,
} from "../src/lib/game-challenges";
import { battleCountdown, clockOffset } from "../src/lib/battle-clock";

const store = new Map<string, string>();
let full = false;
const localStorage = {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => {
    if (full && key.includes("alo-workspace")) throw new Error("QuotaExceededError");
    store.set(key, value);
  },
  removeItem: (key: string) => store.delete(key),
};
Object.assign(globalThis, {
  localStorage,
  window: Object.assign(new EventTarget(), { localStorage }),
});

const monday = new Date(2026, 11, 28, 9);
const tuesday = new Date(2026, 11, 29, 9);
const routine = (more: Partial<Routine> = {}): Routine => ({
  id: "r1",
  name: "Wochenstart",
  days: [1],
  steps: [
    { app: "task", text: "Woche planen" },
    { app: "capture", text: "Ideen der Woche" },
  ],
  enabled: true,
  runs: [],
  ...more,
});
beforeEach(() => {
  store.clear();
  full = false;
  setAloOwner("a");
});

test("ALO-069: a routine runs on its day, once, and only for its account", () => {
  saveRoutines("a", [routine()]);
  assert.deepEqual(runDueRoutines("b", monday), []);
  assert.deepEqual(runDueRoutines("a", tuesday), []);
  assert.equal(listAlo(undefined, "a").length, 0);
  assert.deepEqual(runDueRoutines("a", monday), ["Wochenstart"]);
  assert.deepEqual(runDueRoutines("a", new Date(2026, 11, 28, 22)), []);
  assert.deepEqual(
    listAlo(undefined, "a").map((one) => [one.kind, one.body.title]),
    [
      ["task", "Woche planen"],
      ["capture", "Ideen der Woche"],
    ],
  );
  assert.equal(readRoutines("a")[0].runs.length, 1);
  runDueRoutines("a", new Date(2027, 0, 4, 9));
  assert.equal(listAlo("task", "a").length, 2);
});

test("ALO-069: a second tab that has not seen the run adds nothing twice", () => {
  saveRoutines("a", [routine()]);
  runDueRoutines("a", monday);
  saveRoutines("a", [routine()]);
  runDueRoutines("a", monday);
  assert.equal(listAlo(undefined, "a").length, 2);
});

test("ALO-070: paused routines rest; a full storage is recorded and tried again", () => {
  saveRoutines("a", [routine({ enabled: false })]);
  assert.deepEqual(runDueRoutines("a", monday), []);
  saveRoutines("a", [routine()]);
  full = true;
  assert.deepEqual(runDueRoutines("a", monday), []);
  runDueRoutines("a", monday);
  assert.deepEqual(
    readRoutines("a")[0].runs.map((run) => run.ok),
    [false],
  );
  full = false;
  assert.deepEqual(runDueRoutines("a", monday), ["Wochenstart"]);
});

test("ALO-073: undo removes what the run added, but not what was changed since", () => {
  saveRoutines("a", [routine()]);
  runDueRoutines("a", monday);
  const task = listAlo("task", "a")[0];
  putAlo("task", { ...task.body, done: true }, task.id, "a");
  assert.equal(undoLastRun("a", "r1"), 1);
  assert.deepEqual(
    listAlo(undefined, "a").map((one) => one.kind),
    ["task"],
  );
  assert.equal(undoLastRun("a", "r1"), 0);
  assert.deepEqual(runDueRoutines("a", monday), []);
});

test("ALO-069: unknown actions and damaged lists never run or get replaced", () => {
  assert.throws(() =>
    saveRoutines("a", [routine({ steps: [{ app: "send" as never, text: "x" }] })]),
  );
  assert.throws(() => saveRoutines("a", [routine({ days: [] })]));
  saveRoutines("a", [routine()]);
  const key = [...store.keys()].find((one) => one.includes("alo-routines"))!;
  store.set(key, "[{}]");
  assert.throws(() => runDueRoutines("a", monday));
  assert.equal(store.get(key), "[{}]");
});

test("ALO-188: own challenges count only later games, end on time and stay per account", () => {
  const goal = { id: "c", game: "chess", rounds: 3, from: 10, until: "2026-12-30" };
  assert.deepEqual(challengeProgress(goal, 10, "2026-12-28"), { done: 0, state: "open" });
  assert.deepEqual(challengeProgress(goal, 12, "2026-12-30"), { done: 2, state: "open" });
  assert.deepEqual(challengeProgress(goal, 12, "2026-12-31"), { done: 2, state: "over" });
  assert.deepEqual(challengeProgress(goal, 40, "2027-01-31"), { done: 3, state: "reached" });
  assert.deepEqual(challengeProgress(goal, 0, "2026-12-28"), { done: 0, state: "open" });
  saveGameChallenges("a", [goal]);
  assert.deepEqual(readGameChallenges("a"), [goal]);
  assert.deepEqual(readGameChallenges("b"), []);
  assert.throws(() => saveGameChallenges("a", [{ ...goal, rounds: 0 }]));
});

test("ALO-153: devices with different clocks and late news show the same number", () => {
  const start = 1_000_000;
  for (const wrong of [-90_000, 0, 45_000]) {
    // The question takes 100 ms there and 100 ms back.
    const asked = start - 5_000 + wrong;
    const ahead = clockOffset(asked, start - 4_900, asked + 200);
    const at = (real: number) => battleCountdown(real + wrong + ahead - start);
    assert.deepEqual(
      [0, 900, 1_700, 2_500, 3_300].map((ms) => at(start + ms)),
      [3, 2, 1, 0, null],
    );
  }
  assert.equal(battleCountdown(-500), 3);
});
