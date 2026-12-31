import assert from "node:assert/strict";
import test from "node:test";
import { parseLocalMiraEntry, validateMiraActionCard } from "../src/lib/mira-action-cards.ts";
import { ALO_TOOL_CATALOG } from "../src/lib/alo-tool-catalog.ts";
import { parseMiraCommand } from "../src/lib/mira-command.ts";
import { daysUntil } from "../src/lib/countdown.ts";
import {
  freeSpans,
  gradeAverage,
  neededGrade,
  parseCards,
  parseGrade,
} from "../src/lib/school-tools.ts";
import { byAisle, splitShopping } from "../src/lib/shopping.ts";
import {
  loadsFor,
  oneRepMax,
  platesFor,
  sleepAndTraining,
  tapBpm,
} from "../src/lib/training-tools.ts";

const OWNER = "tools-owner";
const at = (text: string, now = new Date(2026, 11, 29, 10)) => {
  const card = parseMiraCommand(text, validateMiraActionCard, () => null, now);
  if (!card) return null;
  const { schemaVersion: _version, ...rest } = card as Record<string, unknown>;
  return rest;
};

test("the strength tools count like the bar in the gym", () => {
  assert.equal(oneRepMax(100, 1), 100);
  assert.ok(Math.abs(oneRepMax(100, 5)! - 116.67) < 0.1);
  assert.equal(oneRepMax(100, 20), null);
  assert.ok(loadsFor(100).length > 3);
  const loaded = platesFor(100, 20)!;
  assert.deepEqual(loaded.side, [25, 15]);
  assert.equal(tapBpm([0, 500, 1000, 1500]), 120);
});

test("sleep is only compared once there are enough days on both sides", () => {
  const day = (index: number, sleepHours: number | null, reps: number) => ({
    date: `2026-12-${String(index).padStart(2, "0")}`,
    sleepHours,
    reps,
  });
  assert.equal(sleepAndTraining([day(1, 8, 50), day(2, 5, 20)]).ready, false);
  const enough = sleepAndTraining([
    ...[1, 2, 3].map((one) => day(one, 8, 60)),
    ...[4, 5, 6].map((one) => day(one, 6, 40)),
    day(7, null, 500),
  ]);
  assert.ok(enough.ready);
  assert.equal(enough.long.reps, 60);
  assert.equal(enough.short.reps, 40);
});

test("grades keep their weight, and the wanted mark is calculated", () => {
  assert.equal(parseGrade("2+", "grades"), 1.75);
  assert.equal(parseGrade("7", "grades"), null);
  assert.equal(parseGrade("15", "points"), 15);
  const rows = [
    { value: 2, weight: 2 },
    { value: 5, weight: 1 },
  ];
  assert.equal(gradeAverage(rows), 3);
  assert.deepEqual(neededGrade(rows, 2.5, 1, "grades"), { state: "possible", value: 1 });
  assert.equal(neededGrade(rows, 1.5, 1, "grades").state, "impossible");
});

test("free time lies between lessons and appointments", () => {
  assert.deepEqual(
    freeSpans(
      [{ start: "08:00", end: "13:00" }],
      [{ time: "15:00" }] as Parameters<typeof freeSpans>[1],
      { from: "08:00" },
    ),
    [
      { start: "13:00", end: "15:00" },
      { start: "16:00", end: "21:00" },
    ],
  );
});

test("notes become cards, and a line without an answer is named", () => {
  const { cards, skipped } = parseCards("Hund: dog\nKatze = cat\nnur ein Satz");
  assert.deepEqual(cards, [
    { front: "Hund", back: "dog" },
    { front: "Katze", back: "cat" },
  ]);
  assert.equal(skipped, 1);
});

test("a shopping list follows the way through the shop", () => {
  assert.deepEqual(splitShopping("milch, 6 Eier und Brot"), ["Milch", "6 Eier", "Brot"]);
  const aisles = byAisle([{ name: "Milch" }, { name: "Äpfel" }, { name: "Schraube" }]);
  assert.deepEqual(
    aisles.map(([name]) => name),
    ["Obst & Gemüse", "Kühlregal", "Sonstiges"],
  );
});

test("a countdown counts calendar days across the change of the clocks", () => {
  assert.equal(daysUntil("2026-03-30", "2026-03-28"), 2);
  assert.equal(daysUntil("2026-12-28", "2026-12-29"), -1);
});

test("Mira prepares lists, dates, grades and cards from plain sentences", () => {
  assert.deepEqual(at("Setz Milch, Eier und Brot auf die Einkaufsliste"), {
    type: "addShopping",
    items: ["Milch", "Eier", "Brot"],
  });
  assert.deepEqual(at("Einkaufsliste: Nudeln und Tomaten"), {
    type: "addShopping",
    items: ["Nudeln", "Tomaten"],
  });
  assert.deepEqual(at("Countdown bis Sommerferien am 23.7."), {
    type: "addCountdown",
    title: "Sommerferien",
    date: "2027-07-23",
  });
  assert.deepEqual(at("Ich habe eine 2+ in Mathe geschrieben"), {
    type: "addGrade",
    subject: "Mathe",
    grade: 1.75,
  });
  assert.deepEqual(at("Note 3 in Deutsch"), { type: "addGrade", subject: "Deutsch", grade: 3 });
  assert.deepEqual(at("Lernkarten Englisch: Hund = dog\nKatze = cat"), {
    type: "createCards",
    deck: "Englisch",
    cards: [
      { front: "Hund", back: "dog" },
      { front: "Katze", back: "cat" },
    ],
  });
  for (const text of ["3 in Berlin", "Was kostet Milch?", "Wo finde ich eine Einkaufsliste?"])
    assert.equal(at(text), null, text);
  const both = at("Schreib Milch auf die Einkaufsliste und weck mich um 7 Uhr") as {
    type: string;
    actions: { type: string }[];
  };
  assert.deepEqual(
    both.actions.map(({ type }) => type),
    ["addShopping", "setAlarm"],
  );
});

test("Mira opens a tool with its first value, but only when it is meant", () => {
  assert.deepEqual(at("Metronom 90"), { type: "openTool", tool: "metronome", start: "90" });
  assert.deepEqual(at("Wann habe ich morgen frei?"), {
    type: "openTool",
    tool: "freetime",
    start: "2026-12-30",
  });
  assert.deepEqual(at("Öffne die Einkaufsliste"), { type: "openTool", tool: "shopping" });
  assert.deepEqual(at("Welche Scheiben brauche ich für 82,5 kg?"), {
    type: "openTool",
    tool: "plates",
    start: "82,5",
  });
  assert.equal(at("Was ist ein Metronom?"), null);
});

test("all 42 regular tools can be prepared from an explicit natural command", () => {
  for (const entry of ALO_TOOL_CATALOG) {
    const card = at(`Öffne ${entry.title}`);
    assert.deepEqual(card, { type: "openTool", tool: entry.id }, entry.title);
    assert.ok(validateMiraActionCard({ type: "openTool", schemaVersion: 1, tool: entry.id }));
  }
  assert.equal(ALO_TOOL_CATALOG.length, 42);
  assert.equal(at("Was ist PDF-Studio?"), null);
  assert.equal(at("Öffne Dart-Duell"), null);
  assert.equal(validateMiraActionCard({ type: "openTool", schemaVersion: 1, tool: "darts" }), null);
  assert.equal(
    validateMiraActionCard({ type: "openTool", schemaVersion: 1, tool: "pdf", start: "private" }),
    null,
  );
});

test("a confirmed card writes its rows once and takes back only untouched ones", async () => {
  const storage = new Map<string, string>();
  const localStorage = {
    get length() {
      return storage.size;
    },
    key: (index: number) => [...storage.keys()][index] ?? null,
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => void storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  };
  const window = Object.assign(new EventTarget(), { localStorage });
  Object.assign(globalThis, { window, localStorage });
  const { setAloOwner } = await import("../src/lib/alo-store.ts");
  const { changeAloRow, readAloList } = await import("../src/lib/alo-lists.ts");
  const { doMiraAction, isMiraStep, undoMiraSteps } = await import("../src/lib/mira-doing.ts");
  setAloOwner(OWNER);
  const card = parseLocalMiraEntry("Einkaufsliste: Milch, Brot")!;
  const steps = doMiraAction(card, OWNER);
  assert.ok(steps.every(isMiraStep));
  assert.equal(readAloList("shopping", OWNER).length, 2);
  assert.deepEqual(doMiraAction(card, OWNER), []);
  changeAloRow("shopping", OWNER, readAloList("shopping", OWNER)[0].id, { done: true });
  assert.equal(undoMiraSteps(steps, OWNER), 1);
  assert.deepEqual(
    readAloList("shopping", OWNER).map(({ name }) => name),
    ["Milch"],
  );
});

test("catalogue tool dispatch is current-owner scoped and cannot open an admin tool", async () => {
  const storage = new Map<string, string>();
  const localStorage = {
    get length() {
      return storage.size;
    },
    key: (index: number) => [...storage.keys()][index] ?? null,
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => void storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  };
  Object.assign(globalThis, {
    window: Object.assign(new EventTarget(), { localStorage }),
    localStorage,
  });
  const { setAloOwner, getAloOwnerEpoch } = await import("../src/lib/alo-store.ts");
  const { openMiraCatalogueTool } = await import("../src/lib/mira-tool-access.ts");
  setAloOwner(OWNER);
  const epoch = getAloOwnerEpoch();
  const studios: string[] = [];
  const rooms: unknown[] = [];
  const opened = (event: Event) => rooms.push((event as CustomEvent).detail);
  window.addEventListener("alo-open-workspace", opened);
  try {
    assert.equal(
      openMiraCatalogueTool("pdf", OWNER, epoch, (id) => studios.push(id)),
      true,
    );
    assert.deepEqual(studios, ["pdf"]);
    assert.equal(
      openMiraCatalogueTool("today", OWNER, epoch, () => {}),
      true,
    );
    assert.deepEqual(rooms, [{ userId: OWNER, tab: "today" }]);
    assert.equal(
      openMiraCatalogueTool("darts", OWNER, epoch, () => {}),
      false,
    );
    assert.equal(
      openMiraCatalogueTool("pdf", OWNER, epoch + 1, () => {}),
      false,
    );
    setAloOwner("another-tools-owner");
    assert.equal(
      openMiraCatalogueTool("pdf", OWNER, epoch, () => {}),
      false,
    );
  } finally {
    window.removeEventListener("alo-open-workspace", opened);
  }
});
