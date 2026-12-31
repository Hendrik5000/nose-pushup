import assert from "node:assert/strict";
import test from "node:test";
import {
  isLocalMiraEntryCommand,
  parseLocalMiraEntry,
  validateMiraActionCard,
} from "../src/lib/mira-action-cards.ts";
import { parseMiraCommand } from "../src/lib/mira-command.ts";

const parse = (text: string) => {
  const card = parseLocalMiraEntry(text);
  if (!card) return null;
  // Every prepared card is one that Mira's own check accepts unchanged.
  assert.deepEqual(validateMiraActionCard(card), card);
  const { schemaVersion: _version, ...rest } = card as Record<string, unknown>;
  return rest;
};
const at = (text: string, now: Date) =>
  parseMiraCommand(text, validateMiraActionCard, () => null, now);

test("health values are read as said, in one card", () => {
  assert.deepEqual(parse("500 ml getrunken, 7 Stunden geschlafen"), {
    type: "logHealth",
    waterMl: 500,
    sleepHours: 7,
  });
  assert.deepEqual(parse("Ich habe heute 0,5 l Wasser getrunken."), {
    type: "logHealth",
    waterMl: 500,
  });
  assert.deepEqual(parse("Mira, trage bitte 250 ml Wasser ein"), {
    type: "logHealth",
    waterMl: 250,
  });
  assert.deepEqual(parse("Trage 250 ml Wasser ein"), { type: "logHealth", waterMl: 250 });
  assert.deepEqual(parse("7,5 Stunden gut geschlafen und Stimmung 4 von 5"), {
    type: "logHealth",
    sleepHours: 7.5,
    sleepQuality: 4,
    mood: 4,
  });
  assert.deepEqual(parse("von 23:15 bis 7 Uhr geschlafen"), {
    type: "logHealth",
    sleepHours: 7.75,
  });
  assert.deepEqual(parse("250 ml getrunken und 500 ml getrunken"), {
    type: "logHealth",
    waterMl: 750,
  });
  for (const text of [
    "500 ml",
    "500 ml Milch",
    "Wie viel sind 500 ml Wasser?",
    "7 Stunden geschlafen, 8 Stunden geschlafen",
    "900 l Wasser getrunken",
    "Ich habe heute nur 4 Stunden geschlafen, was soll ich jetzt tun",
  ])
    assert.equal(parse(text), null, text);
});

test("a training needs sets or a verb, and keeps its pause", () => {
  assert.deepEqual(parse("3 × 15 Liegestütze, 60 Sekunden Pause"), {
    type: "startWorkout",
    exerciseId: "pushup",
    sets: 3,
    reps: 15,
    restSeconds: 60,
  });
  assert.deepEqual(parse("Starte 4 Sätze mit 12 Kniebeugen und 2 Minuten Pause"), {
    type: "startWorkout",
    exerciseId: "squat",
    sets: 4,
    reps: 12,
    restSeconds: 120,
  });
  assert.deepEqual(parse("starte 3x45 Sekunden Plank"), {
    type: "startWorkout",
    exerciseId: "plank",
    sets: 3,
    reps: 45,
  });
  assert.deepEqual(parse("Mach 20 Burpees"), {
    type: "startWorkout",
    exerciseId: "burpee",
    sets: 1,
    reps: 20,
  });
  assert.equal(parse("Ich habe gerade 15 Push-Ups gemacht"), null);
  assert.equal(parse("20 Liegestütze"), null);
  assert.equal(parse("30 x 90 Liegestütze"), null);
});

test("the alarm understands how people say the time", () => {
  for (const [text, time] of [
    ["Weck mich um 6:30", "06:30"],
    ["Wecke mich bitte morgen früh um 6 Uhr 45", "06:45"],
    ["Stell den Wecker auf 7", "07:00"],
    ["Weck mich um halb sieben", "06:30"],
    ["Weck mich um viertel vor acht", "07:45"],
  ])
    assert.deepEqual(parse(text), { type: "setAlarm", enabled: true, time }, text);
  assert.deepEqual(parse("Schalte den Wecker aus"), { type: "setAlarm", enabled: false });
  assert.equal(parse("Weck mich um 25 Uhr"), null);
  assert.equal(parse("Weck mich um 6:75"), null);
});

test("routines need clear days and something to do", () => {
  assert.deepEqual(parse("Jeden Montag Sporttasche packen"), {
    type: "createRoutine",
    name: "Sporttasche packen",
    days: [1],
    tasks: ["Sporttasche packen"],
  });
  assert.deepEqual(parse("Jeden Dienstag und Donnerstag Vokabeln lernen")?.days, [2, 4]);
  assert.deepEqual(parse("Montags, mittwochs und freitags laufen gehen")?.days, [1, 3, 5]);
  assert.deepEqual(parse("Werktags Brotdose spülen")?.days, [1, 2, 3, 4, 5]);
  assert.deepEqual(parse("Erinnere mich jeden Tag an die Zahnspange")?.tasks, ["Zahnspange"]);
  assert.equal(parse("Täglich grüßt das Murmeltier"), null);
  assert.equal(parse("Jeden Montag muss ich früh aufstehen"), null);
  // A routine has no time of day; the model can say so.
  assert.equal(parse("Jeden Montag um 18 Uhr Sporttasche packen"), null);
  assert.equal(parse("Montag Sporttasche packen"), null);
});

test("a reminder gets the next fitting date and never a guessed hour", () => {
  // A Tuesday.
  const now = new Date(2026, 11, 29, 14);
  const read = (text: string) => {
    const card = at(text, now);
    return card?.type === "saveReminder" ? [card.title, card.date, card.time] : null;
  };
  assert.deepEqual(read("Erinnere mich morgen um 18 Uhr an Training"), [
    "Training",
    "2026-12-30",
    "18:00",
  ]);
  assert.deepEqual(read("Erinnere mich an den Zahnarzt am Freitag um 9:30"), [
    "Zahnarzt",
    "2027-01-01",
    "09:30",
  ]);
  assert.deepEqual(read("Erinnere mich am Dienstag um 8 Uhr daran, Blumen zu gießen")?.slice(1), [
    "2027-01-05",
    "08:00",
  ]);
  assert.deepEqual(read("Erinnere mich am 3.1. um 10 Uhr an Oma")?.[1], "2027-01-03");
  assert.equal(read("Erinnere mich am 31.2. um 10 Uhr an Oma"), null);
  assert.equal(read("Erinnere mich morgen um 8 an Training"), null);
});

test("several wishes become one bundle, or none at all", () => {
  const bundle = parse("Weck mich um 6:30, 500 ml getrunken und jeden Montag Sporttasche packen");
  assert.equal(bundle?.type, "bundle");
  assert.deepEqual(
    (bundle?.actions as { type: string }[]).map((action) => action.type),
    ["setAlarm", "logHealth", "createRoutine"],
  );
  assert.equal(
    (parse("Aufgabe: Milch kaufen\nWeck mich um 7 Uhr")?.actions as unknown[]).length,
    2,
  );
  assert.deepEqual(
    (
      parse("Jeden Montag und Donnerstag Sporttasche packen und Aufgabe: Milch kaufen")
        ?.actions as { type: string }[]
    ).map((action) => action.type),
    ["createRoutine", "createAloEntry"],
  );
  assert.deepEqual(parse("Jeden Montag Tasche packen und Brotdose spülen")?.days, [1]);
  assert.equal(parse("Weck mich um 6:30 und erzähl mir einen Witz"), null);
  // Opening a training leaves the chat, so it cannot be one of several.
  assert.equal(parse("Weck mich um 6:30 und starte 20 Burpees"), null);
  assert.equal(parse("Aufgabe: Milch kaufen und Brot holen")?.title, "Milch kaufen und Brot holen");
});

test("ordinary questions stay with the model", () => {
  for (const text of [
    "Hallo",
    "Wann soll ich schlafen?",
    "Schreibe einen Text über Wasser und Schlaf",
    "Was ist besser, 3 x 15 Liegestütze oder 5 x 10?",
    "Erkläre mir den Wecker",
    "x".repeat(2000),
  ])
    assert.equal(isLocalMiraEntryCommand(text), false, text);
});

test("a model cannot slip anything past the check", () => {
  const ok = { type: "logHealth", schemaVersion: 1, waterMl: 500 };
  for (const card of [
    { ...ok, waterMl: 0 },
    { ...ok, waterMl: 500.5 },
    { ...ok, extra: 1 },
    { type: "logHealth", schemaVersion: 1 },
    { type: "logHealth", schemaVersion: 1, sleepHours: 7.1 },
    { type: "logHealth", schemaVersion: 1, mood: 6 },
    { type: "startWorkout", schemaVersion: 1, exerciseId: "constructor", sets: 1, reps: 1 },
    { type: "startWorkout", schemaVersion: 1, exerciseId: "pushup", sets: 21, reps: 1 },
    { type: "setAlarm", schemaVersion: 1, enabled: true },
    { type: "setAlarm", schemaVersion: 1, enabled: true, time: "6:30" },
    { type: "createRoutine", schemaVersion: 1, name: "a", days: [1, 1], tasks: ["b"] },
    { type: "createRoutine", schemaVersion: 1, name: "a", days: [1], tasks: ["<b>"] },
    { type: "bundle", schemaVersion: 1, actions: [ok] },
    {
      type: "bundle",
      schemaVersion: 1,
      actions: [ok, { type: "bundle", schemaVersion: 1, actions: [ok, ok] }],
    },
    { type: "bundle", schemaVersion: 1, actions: [ok, { ...ok, waterMl: -1 }] },
  ])
    assert.equal(validateMiraActionCard(card), null, JSON.stringify(card));
});
