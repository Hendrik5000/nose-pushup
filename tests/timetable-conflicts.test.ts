import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  findDuplicateTimetableEntry,
  findTimetableConflicts,
  parseTimetableEntries,
} from "../src/lib/timetable";

const read = (path: string) => readFileSync(path, "utf-8");

const entries = parseTimetableEntries([
  { id: "tt-a", day: 0, start: "08:00", end: "09:30", title: "Mathe" },
  { id: "tt-b", day: 0, start: "09:00", end: "10:00", title: "Sport" },
  { id: "tt-c", day: 0, start: "12:00", end: "13:00", title: "Mittag" },
  { id: "tt-d", day: 1, start: "09:00", end: "10:00", title: "Dienstag parallel" },
  { id: "tt-e", day: 1, start: "08:30", end: "09:30", title: "Dienstag auch" },
]);

test("Alo 1.275: findTimetableConflicts meldet echte Überlappungen am selben Tag ehrlich", () => {
  const conflicts = findTimetableConflicts(entries);
  // Paare: (a,b) am Montag, (d,e) am Dienstag — c überlappt mit niemandem.
  assert.equal(conflicts.length, 2);
  const pairIds = conflicts.map(({ a, b }) => [a.id, b.id].sort().join("+"));
  assert.ok(pairIds.includes("tt-a+tt-b"), "Montag-Überlappung 09:00–09:30 erkannt");
  assert.ok(pairIds.includes("tt-d+tt-e"), "Dienstag-Überlappung erkannt");
});

test("Alo 1.275: überlappungsfreie Pläne und angrenzende Stunden bleiben konfliktfrei", () => {
  // Angrenzend ist nicht überlappend: 08:00–09:00 und 09:00–10:00.
  const adjacent = parseTimetableEntries([
    { id: "tt-adj1", day: 2, start: "08:00", end: "09:00", title: "Block 1" },
    { id: "tt-adj2", day: 2, start: "09:00", end: "10:00", title: "Block 2" },
  ]);
  assert.deepEqual(findTimetableConflicts(adjacent), []);
  assert.deepEqual(findTimetableConflicts([]), []);
});

test("Alo 1.275: findDuplicateTimetableEntry erkennt echte Duplikate — auch nach Text-Normalisierung", () => {
  const existing = parseTimetableEntries([
    { id: "tt-x", day: 3, start: "10:00", end: "11:00", title: "Mathe", room: "Raum 204" },
  ]);

  // Exakt gleich → Duplikat
  assert.ok(
    findDuplicateTimetableEntry(existing, {
      day: 3,
      start: "10:00",
      end: "11:00",
      title: "Mathe",
      room: "Raum 204",
    }),
  );

  // Whitespace/Case im Titel wird normalisiert → weiterhin Duplikat
  assert.ok(
    findDuplicateTimetableEntry(existing, {
      day: 3,
      start: "10:00",
      end: "11:00",
      title: "  mathe  ",
      room: "Raum 204",
    }),
  );

  // Anderer Tag / andere Zeit / anderer Titel / anderer Raum → ehrlich KEIN Duplikat
  assert.equal(
    findDuplicateTimetableEntry(existing, {
      day: 4,
      start: "10:00",
      end: "11:00",
      title: "Mathe",
      room: "Raum 204",
    }),
    null,
  );
  assert.equal(
    findDuplicateTimetableEntry(existing, {
      day: 3,
      start: "10:30",
      end: "11:30",
      title: "Mathe",
      room: "Raum 204",
    }),
    null,
  );
  assert.equal(
    findDuplicateTimetableEntry(existing, {
      day: 3,
      start: "10:00",
      end: "11:00",
      title: "Sport",
      room: "Raum 204",
    }),
    null,
  );
  assert.equal(
    findDuplicateTimetableEntry(existing, {
      day: 3,
      start: "10:00",
      end: "11:00",
      title: "Mathe",
      room: "Raum 205",
    }),
    null,
  );
  assert.equal(
    findDuplicateTimetableEntry([], { day: 0, start: "08:00", end: "09:00", title: "X" }),
    null,
  );
});

test("Alo 1.275: Verdrahtung — Stundenplan-Widget zeigt Konflikte und lehnt Duplikate ehrlich ab", () => {
  const card = read("src/components/DashboardTimetableCard.tsx");
  const lib = read("src/lib/timetable.ts");

  assert.match(lib, /export function findTimetableConflicts/);
  assert.match(lib, /export function findDuplicateTimetableEntry/);

  // Konflikt-Badges sind echt verdrahtet (beide Renderstellen) und für
  // Hilfsmittel erklärt (title-Attribut).
  assert.match(card, /findTimetableConflicts\(entries\)/);
  assert.match(card, /conflict=\{conflictIds\.has\(entry\.id\)\}/);
  assert.match(card, /Überschneidet sich mit einem anderen Termin/);
  assert.match(card, /Überschneidung/);

  // Duplikate werden abgelehnt, nicht still doppelt gespeichert.
  assert.match(card, /findDuplicateTimetableEntry\(entries, \{ day, end, room, start, title \}\)/);
  assert.match(card, /Dieser Termin existiert bereits/);
  // Die Ablehnung passiert VOR dem addTimetableEntry-Persist (Reihenfolge im Code).
  const duplicateCheck = card.indexOf("findDuplicateTimetableEntry(entries,");
  const addCall = card.indexOf("addTimetableEntry(entries,");
  assert.ok(duplicateCheck > -1 && addCall > duplicateCheck, "Duplikatscheck vor dem Hinzufügen");
});
