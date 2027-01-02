import assert from "node:assert/strict";
import { createDiaryStore, editDiaryRows, validDiaryRows, diaryToday } from "./native-diary.js";
const v = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const today = "2027-01-02",
  yesterday = "2027-01-01";
const empty = { day: today, version: "", mood: 4, text: "Ein schöner Tag\nEine Zeile." };
const ok = () => true,
  map = new Map();
const shelf = createDiaryStore({
  getItemAsync: async (k) => map.get(k) ?? null,
  setItemAsync: async (k, val) => map.set(k, val),
});
assert.equal(diaryToday(new Date(2027, 0, 2, 12)), today);
assert(validDiaryRows([]));
const [first] = await shelf.change("a", ok, empty, v(1));
assert.deepEqual(first, { ...empty, version: v(1) });
assert.deepEqual(await shelf.read("b", ok), []);
const [updated] = await shelf.change("a", ok, { ...first, mood: null, text: "Geändert" }, v(2));
await assert.rejects(shelf.change("a", ok, first, v(3)), /inzwischen/);
assert.deepEqual(await shelf.read("a", ok), [updated]);
const previous = { ...empty, day: yesterday, text: "Gestern" };
await shelf.change("a", ok, previous, v(3));
assert.deepEqual(
  (await shelf.read("a", ok)).map((row) => row.day),
  [today, yesterday],
);
const older = (await shelf.read("a", ok))[1];
await shelf.change("a", ok, older, v(4), true);
assert.equal((await shelf.read("a", ok)).length, 1);
await shelf.change("a", ok, { ...older, version: "" }, v(5));
assert.equal((await shelf.read("a", ok)).length, 2);
for (const invalid of [
  { ...empty, day: "2027-02-29" },
  { ...empty, text: "\u0000" },
  { ...empty, mood: 6 },
  { ...empty, text: "a".repeat(4001) },
  { ...empty, mood: null, text: " " },
])
  assert.throws(() => editDiaryRows([], invalid, v(1)), /prüfen/);
let rows = [];
for (let i = 1; i <= 3; i++)
  rows = editDiaryRows(rows, { ...empty, day: "2027-01-0" + i, text: "x".repeat(4000) }, v(i));
assert.throws(
  () => editDiaryRows(rows, { ...empty, day: "2027-01-04", text: "x".repeat(4000) }, v(4)),
  /voll/,
);
map.set("tools.diary.bad", "{invalid");
await assert.rejects(shelf.change("bad", ok, empty, v(99)));
assert.equal(map.get("tools.diary.bad"), "{invalid");
let resolveRead,
  signalRead,
  current = true,
  writes = 0;
const waiting = new Promise((resolve) => {
  resolveRead = resolve;
});
const started = new Promise((resolve) => {
  signalRead = resolve;
});
const delayed = createDiaryStore({
  getItemAsync: async () => {
    signalRead();
    return waiting;
  },
  setItemAsync: async () => {
    writes++;
  },
});
const saving = delayed.change("a", () => current, empty, v(1));
await started;
current = false;
resolveRead(null);
await assert.rejects(saving, /gewechselt/);
assert.equal(writes, 0);
console.log(
  "Diary: bounds, local dates, owner isolation, stale revisions, undo and corrupt storage passed",
);
