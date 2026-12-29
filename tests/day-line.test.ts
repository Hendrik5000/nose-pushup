import assert from "node:assert/strict";
import test from "node:test";
import { dayLine, nextUp, untilTime } from "../src/lib/day-line.ts";

const sources = {
  lessons: [
    { id: "m", start: "08:00", end: "08:45", title: "Mathe", room: "204" },
    { id: "d", start: "09:00", end: "09:45", title: "Deutsch", room: "" },
  ],
  appointments: [
    { id: "z", time: "16:30", title: "Zahnarzt", category: "appointment" },
    { id: "t", time: "18:00", title: "Beine", category: "training" },
    { id: "s", time: "23:30", title: "Neujahr", category: "free-time" },
  ],
  countdowns: [{ id: "c", title: "Zeugnis" }],
  tasks: [
    { id: "a", title: "Mappe", late: true },
    { id: "b", title: "Anruf", late: false, time: "12:00" },
  ],
};

test("the day runs in order and things without a time follow", () => {
  const items = dayLine(sources, "09:10");
  assert.deepEqual(
    items.map((one) => one.title),
    ["Mathe", "Deutsch", "Anruf", "Zahnarzt", "Beine", "Neujahr", "Zeugnis", "Mappe"],
  );
  assert.deepEqual(
    items.filter((one) => one.over).map((one) => one.title),
    ["Mathe"],
  );
  assert.deepEqual(
    items.filter((one) => one.now).map((one) => one.title),
    ["Deutsch"],
  );
  assert.equal(nextUp(items)?.title, "Anruf");
  assert.equal(items.find((one) => one.title === "Beine")?.kind, "training");
  assert.equal(items.at(-1)?.note, "Überfällig");
});

test("an open task never counts as over, and a late appointment lasts until midnight", () => {
  const items = dayLine(sources, "23:59");
  assert.equal(items.find((one) => one.title === "Anruf")?.over, false);
  assert.equal(items.find((one) => one.title === "Neujahr")?.now, true);
  assert.equal(nextUp(items), null);
});

test("the wait is said in words", () => {
  assert.equal(untilTime("10:01", "10:00"), "in 1 Minute");
  assert.equal(untilTime("12:05", "10:00"), "in 2 Stunden 5 Minuten");
  assert.equal(untilTime("11:00", "10:00"), "in 1 Stunde");
});
