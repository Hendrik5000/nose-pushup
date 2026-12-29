import assert from "node:assert/strict";
import test from "node:test";
import { parseLocalMiraEntry, validateMiraActionCard } from "../src/lib/mira-action-cards.ts";
import { getAloOwner, setAloOwner, getAloOwnerEpoch } from "../src/lib/alo-store.ts";
import {
  validateCalendarDraft,
  calendarWeekSummary,
  parseCalendarCommand,
  readCalendar,
  saveCalendarEntry,
  deleteCalendarEntry,
} from "../src/lib/alo-calendar.ts";
test("validates real date, time and title without guessing", () => {
  assert.deepEqual(parseCalendarCommand("Termin: Training 2027-01-03 18:30"), {
    title: "Training",
    date: "2027-01-03",
    time: "18:30",
  });
  assert.equal(parseCalendarCommand("Termin: Training 2027-02-30 18:30"), null);
  assert.equal(validateCalendarDraft({ title: "x", date: "2027-01-01", time: "24:00" }), null);
  assert.equal(parseCalendarCommand("Wann ist Termin: Training 2027-01-03 18:30"), null);
});
test("calendar CRUD, duplicate and stale account guard", () => {
  const orig = globalThis.window,
    owner = getAloOwner();
  const storage = new Map<string, string>();
  Object.defineProperty(globalThis, "window", {
    value: {
      localStorage: {
        getItem: (k: string) => storage.get(k) ?? null,
        setItem: (k: string, v: string) => storage.set(k, v),
      },
      dispatchEvent: () => true,
    },
    configurable: true,
    writable: true,
  });
  try {
    setAloOwner("one");
    const epoch = getAloOwnerEpoch();
    const draft = { title: "Training", date: "2027-01-03", time: "18:30" };
    const row = saveCalendarEntry("one", epoch, draft);
    assert.equal(saveCalendarEntry("one", epoch, draft).id, row.id);
    assert.equal(readCalendar("one").length, 1);
    saveCalendarEntry("one", epoch, { ...draft, time: "19:30" }, row.id);
    assert.equal(readCalendar("one")[0].time, "19:30");
    setAloOwner("two");
    assert.deepEqual(readCalendar("two"), []);
    assert.throws(() => readCalendar("one"));
    setAloOwner("one");
    assert.throws(() => deleteCalendarEntry("one", epoch, row.id));
    deleteCalendarEntry("one", getAloOwnerEpoch(), row.id);
    assert.deepEqual(readCalendar("one"), []);
  } finally {
    setAloOwner(owner);
    Object.defineProperty(globalThis, "window", {
      value: orig,
      configurable: true,
      writable: true,
    });
  }
});

test("Mira calendar proposal is explicit and validated, including exact persisted card schema", () => {
  const card = parseLocalMiraEntry("Termin: Training 2027-01-03 18:30");
  assert.equal(card?.type, "createCalendarEntry");
  assert.deepEqual(validateMiraActionCard(card), card);
  assert.equal(validateMiraActionCard({ ...card, extra: "x" }), null);
  assert.equal(parseLocalMiraEntry("Termin: Training morgen"), null);
});

test("weekly plan separates explicit training/free time from due tasks and handles year boundary", () => {
  const week = calendarWeekSummary(
    "2027-01-01",
    [
      { id: "a", title: "Training", date: "2027-01-01", time: "16:00", category: "training" },
      { id: "b", title: "Freizeit", date: "2027-01-01", time: "17:00", category: "free-time" },
      { id: "c", title: "Termin", date: "2027-01-01", time: "18:00" },
    ],
    [
      { kind: "task", deleted: false, body: { title: "task", due: "2027-01-01", done: false } },
      { kind: "task", deleted: false, body: { due: "2027-01-01", done: true } },
    ],
  );
  assert.equal(week[0].date, "2026-12-28");
  assert.equal(week[6].date, "2027-01-03");
  assert.deepEqual(week[4], {
    date: "2027-01-01",
    appointments: 1,
    training: 1,
    freeTime: 1,
    plannedTasks: 0,
    dueTasks: 1,
  });
  assert.equal(week[0].freeTime, 0);
});
