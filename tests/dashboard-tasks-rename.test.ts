import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { parseTasks, renameTask } from "../src/lib/tasks";
import { upcomingTimetableSlots, type TimetableEntry } from "../src/lib/timetable";
const read = (path: string) => readFileSync(path, "utf-8");

test("Alo 1.278: renameTask benennt ehrlich um — leerer Titel verwirft statt zu zerstören", () => {
  const base = parseTasks([{ id: "task-rn-1", title: "Alter Titel" }]);

  const { tasks: renamed, renamed: ok } = renameTask(base, "task-rn-1", "  Neuer  Titel ");
  assert.equal(ok, true);
  assert.equal(renamed.find((t) => t.id === "task-rn-1")!.title, "Neuer Titel");
  assert.equal(base[0]!.title, "Alter Titel", "Original unverändert");

  // Gleichbleibender Titel → ehrlich "nichts geändert" (Inhalt bleibt identisch)
  const same = renameTask(renamed, "task-rn-1", "Neuer Titel");
  assert.equal(same.renamed, false);
  assert.deepEqual(same.tasks, renamed, "Liste bleibt inhaltlich unverändert");

  // Leerer Titel verwirft die Umbenennung, statt die Aufgabe still zu zerstören
  const empty = renameTask(renamed, "task-rn-1", "   ");
  assert.equal(empty.renamed, false);
  assert.equal(empty.tasks.find((t) => t.id === "task-rn-1")!.title, "Neuer Titel");

  // Fremde ID → nichts passiert
  const foreign = renameTask(renamed, "task-andere", "X");
  assert.equal(foreign.renamed, false);
});

test("Alo 1.278: Wochenlabels tragen das echte Datum auch über Monatsgrenzen", () => {
  const now = new Date();
  now.setFullYear(2026, 11, 30); // Mittwoch, 30. Dezember 2026
  now.setHours(12, 0, 0, 0);
  const entries: TimetableEntry[] = [
    { id: "tt-jan", day: 4, start: "08:00", end: "09:00", title: "Januar" },
  ];
  const slots = upcomingTimetableSlots(entries, now);
  assert.equal(slots.length, 1);
  // Freitag, 1.1.2027 → "Freitag · 1.1." (echtes Datum über die Monatsgrenze)
  assert.equal(slots[0]!.label, "Freitag · 1.1.");
});

test("Alo 1.278: Verdrahtung — Inline-Bearbeitung, Konflikt-Zähler, Als-Nächstes-Hero", () => {
  const card = read("src/components/DashboardTasksCard.tsx");
  const timetableCard = read("src/components/DashboardTimetableCard.tsx");
  const week = read("src/components/DashboardWeekCard.tsx");

  // Inline-Umbenennen ist echt verdrahtet: Speichern ruft renameTask, Abbruch
  // bleibt ohne Wirkung, Enter/Escape sind belegt.
  assert.match(card, /renameTask\(tasks, editingId, editingTitle\)/);
  assert.match(card, /Aufgabentitel bearbeiten/);
  assert.match(card, /if \(event\.key === "Escape"\) cancelEdit\(\)/);
  assert.match(card, /Umbenennen/);
  assert.match(card, /aria-label=\{`Aufgabe "\$\{task\.title\}" umbenennen`\}/);

  // Stundenplan-Kopf benennt echte Überschneidungen ehrlich
  assert.match(timetableCard, /conflictIds\.size > 0/);
  assert.match(timetableCard, /Überschneidungen/);

  // Wochenblick: ehrlicher Als-Nächstes-Hinweis nur wenn nichts läuft
  assert.match(week, /Als Nächstes/);
  assert.match(week, /if \(slot\.current\) return null;/);
  assert.match(week, /slots\.find\(\(item\) => item\.status === "upcoming"\)/);
});
