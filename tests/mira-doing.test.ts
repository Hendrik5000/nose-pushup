import assert from "node:assert/strict";
import test, { after, beforeEach } from "node:test";
import { readAlarmSettings, saveAlarmSettings } from "../src/lib/alarm.ts";
import { readRoutines, runDueRoutines, saveRoutines } from "../src/lib/alo-routines.ts";
import { listAlo, putAlo, setAloOwner } from "../src/lib/alo-store.ts";
import { getMood, getWaterMl, setMood, setWaterMl } from "../src/lib/extra-features.ts";
import { readLocal } from "../src/lib/local-store.ts";
import {
  confirmedMiraCard,
  readMiraActivity,
  recordMiraActivity,
  undoMiraActivity,
} from "../src/lib/mira-activity-log.ts";
import { doMiraAction, isMiraStep, undoMiraSteps } from "../src/lib/mira-doing.ts";
import { dateKeyOffset } from "../src/lib/sleep-log.ts";
import type { MiraActionCard } from "../src/lib/mira-action-cards.ts";

const before = globalThis.window;
let storage = new Map<string, string>();
let full = "";
const localStorage = {
  get length() {
    return storage.size;
  },
  key: (index: number) => [...storage.keys()][index] ?? null,
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => {
    if (full && key.includes(full)) throw new Error("quota");
    storage.set(key, value);
  },
  removeItem: (key: string) => storage.delete(key),
};
beforeEach(() => {
  storage = new Map();
  full = "";
  Object.defineProperty(globalThis, "window", {
    value: Object.assign(new EventTarget(), { localStorage }),
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, "localStorage", {
    value: localStorage,
    configurable: true,
    writable: true,
  });
  setAloOwner("anna");
});
after(() => {
  setAloOwner(null);
  Object.defineProperty(globalThis, "window", {
    value: before,
    configurable: true,
    writable: true,
  });
});

const card = (value: object) => ({ schemaVersion: 1, ...value }) as MiraActionCard;
const everything = card({
  type: "bundle",
  actions: [
    card({ type: "logHealth", waterMl: 500, sleepHours: 7.5, mood: 4 }),
    card({ type: "setAlarm", enabled: true, time: "06:30" }),
    card({ type: "createRoutine", name: "Tasche", days: [1], tasks: ["Tasche packen"] }),
    card({ type: "createAloEntry", kind: "task", title: "Milch", text: "Milch" }),
    card({ type: "createCalendarEntry", title: "Arzt", date: "2027-03-01", time: "10:00" }),
  ],
});
const state = () => ({
  water: getWaterMl(),
  sleep: readLocal<Record<string, unknown>>("sleep-log", {})[dateKeyOffset(0)] ?? null,
  mood: getMood(),
  alarm: readAlarmSettings("anna").enabled && readAlarmSettings("anna").time,
  routines: readRoutines("anna").length,
  tasks: listAlo("task", "anna").length,
});

test("one confirmation writes everything, and one undo restores what was there", () => {
  setWaterMl(300);
  setMood(2);
  saveAlarmSettings("anna", { enabled: true, time: "08:00" });
  const start = state();
  const steps = doMiraAction(everything, "anna");
  assert.ok(steps.every(isMiraStep));
  const now = state();
  assert.equal(now.water, 800);
  assert.equal(now.mood, 4);
  assert.equal(now.alarm, "06:30");
  assert.equal(now.routines, 1);
  assert.equal(now.tasks, 1);
  assert.equal(undoMiraSteps(JSON.parse(JSON.stringify(steps)), "anna"), 0);
  assert.deepEqual(state(), start);
});

test("the weekdays of an alarm come back with undo and stay when it is only switched off", () => {
  const days = [1, 2, 3];
  saveAlarmSettings("anna", { enabled: true, time: "08:00", days });
  const steps = doMiraAction(card({ type: "setAlarm", enabled: true, time: "06:30" }), "anna");
  assert.equal(readAlarmSettings("anna").days, undefined);
  const kept = JSON.parse(JSON.stringify(steps));
  assert.ok(kept.every(isMiraStep));
  assert.equal(undoMiraSteps(kept, "anna"), 0);
  assert.deepEqual(readAlarmSettings("anna").days, days);
  doMiraAction(card({ type: "setAlarm", enabled: false }), "anna");
  assert.equal(readAlarmSettings("anna").enabled, false);
  assert.deepEqual(readAlarmSettings("anna").days, days);
});

test("undo leaves what the person changed afterwards", () => {
  const steps = doMiraAction(everything, "anna");
  const task = listAlo("task", "anna")[0];
  putAlo("task", { ...task.body, title: "Hafermilch" }, task.id, "anna");
  setMood(5);
  setWaterMl(getWaterMl() + 250);
  assert.equal(undoMiraSteps(steps, "anna"), 2);
  assert.equal(listAlo("task", "anna")[0].body.title, "Hafermilch");
  assert.equal(getMood(), 5);
  // Only Mira's share of the water goes.
  assert.equal(getWaterMl(), 250);
});

test("when one part cannot be saved, nothing stays", () => {
  const start = state();
  full = "routine";
  assert.throws(() => doMiraAction(everything, "anna"));
  full = "";
  assert.deepEqual(state(), start);
});

test("nothing is written for another account or for cards that only open something", () => {
  assert.throws(() => doMiraAction(everything, "ben"));
  assert.throws(() =>
    doMiraAction(card({ type: "startWorkout", exerciseId: "pushup", sets: 1, reps: 10 }), "anna"),
  );
  assert.equal(state().water, 0);
});

test("the log knows confirmed cards and takes an entry back only once", () => {
  const steps = doMiraAction(card({ type: "logHealth", waterMl: 500 }), "anna");
  recordMiraActivity({
    userId: "anna",
    kind: "entry",
    label: "Werte: 500 ml Wasser",
    steps,
    card: "a:1",
  });
  recordMiraActivity({ userId: "anna", kind: "tour", label: "Tour: Health" });
  const entry = confirmedMiraCard("anna", "a:1");
  assert.ok(entry?.steps);
  assert.equal(confirmedMiraCard("anna", "a:2"), null);
  assert.equal(confirmedMiraCard("ben", "a:1"), null);
  assert.equal(undoMiraActivity("anna", entry), 0);
  assert.equal(getWaterMl(), 0);
  assert.equal(confirmedMiraCard("anna", "a:1"), null);
  assert.throws(() => undoMiraActivity("anna", entry));
  assert.equal(readMiraActivity("anna").length, 2);
});

test("undo preserves routines manually changed after confirmation", () => {
  const steps = doMiraAction(
    card({ type: "createRoutine", name: "Tasche", days: [1], tasks: ["Tasche packen"] }),
    "anna",
  );
  const custom = {
    ...readRoutines("anna")[0],
    name: "Schule",
    days: [1, 3],
    steps: [{ app: "task" as const, text: "Bücher einpacken" }],
  };
  saveRoutines("anna", [custom]);
  const kept = undoMiraSteps(steps, "anna");
  assert.deepEqual(readRoutines("anna"), [custom]);
  assert.equal(kept, 1);
});

test("undo preserves routines and entries that have already run", () => {
  const scheduledDay = new Date(2027, 0, 4, 12);
  const steps = doMiraAction(
    card({
      type: "createRoutine",
      name: "Tasche",
      days: [scheduledDay.getDay()],
      tasks: ["Tasche packen"],
    }),
    "anna",
  );
  assert.deepEqual(runDueRoutines("anna", scheduledDay), ["Tasche"]);
  const saved = readRoutines("anna");
  const tasks = listAlo("task", "anna");
  assert.equal(tasks.length, 1);
  const kept = undoMiraSteps(steps, "anna");
  assert.deepEqual(readRoutines("anna"), saved);
  assert.deepEqual(listAlo("task", "anna"), tasks);
  assert.equal(kept, 1);
});
