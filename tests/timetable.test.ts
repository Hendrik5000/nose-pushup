import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  normalizeTimetableEntry,
  parseTimetableEntries,
  describeTimetableEntry,
  timetableStorageKey,
} from "../src/lib/timetable";

const read = (path: string) => readFileSync(path, "utf-8");

test("Alo 1.270: Stundenplan-Eintrag-Validierung verwirft unvollständige Daten ehrlich", () => {
  // Gültiger Eintrag bleibt erhalten
  const ok = normalizeTimetableEntry({
    id: "e1",
    day: 0,
    start: "08:00",
    end: "09:30",
    title: "Mathe",
    room: "A 101",
  });
  assert.ok(ok, "gültiger Eintrag akzeptiert");
  assert.equal(ok!.title, "Mathe");

  // Ende vor/nach Start-Regel
  assert.equal(
    normalizeTimetableEntry({ id: "e2", day: 0, start: "10:00", end: "09:00", title: "X" }),
    null,
    "Ende <= Start wird verworfen",
  );

  // Leerer Titel
  assert.equal(
    normalizeTimetableEntry({ id: "e3", day: 1, start: "08:00", end: "09:00", title: "  " }),
    null,
    "leerer Titel wird verworfen",
  );

  // Ungültiger Tag
  assert.equal(
    normalizeTimetableEntry({ id: "e4", day: 7, start: "08:00", end: "09:00", title: "X" }),
    null,
    "Tag > 6 wird verworfen",
  );

  // Ungültige Uhrzeit
  assert.equal(
    normalizeTimetableEntry({ id: "e5", day: 1, start: "24:00", end: "25:00", title: "X" }),
    null,
    "ungültige Uhrzeit wird verworfen",
  );
});

test("Alo 1.270: parseTimetableEntries sortiert nach Tag und Startzeit und dedupliziert", () => {
  const entries = parseTimetableEntries([
    { id: "late-1", day: 2, start: "10:00", end: "11:00", title: "Spät" },
    { id: "early-1", day: 0, start: "09:00", end: "10:00", title: "Früh" },
    { id: "late-1", day: 2, start: "10:00", end: "11:00", title: "Spät-Duplikat" },
    { id: "mid-1", day: 1, start: "14:00", end: "15:00", title: "Mittig" },
  ]);
  assert.deepEqual(
    entries.map((entry) => entry.id),
    ["early-1", "mid-1", "late-1"],
    "sortiert nach Tag → Startzeit, Duplikat entfernt",
  );
});

test("Alo 1.270: describeTimetableEntry bildet echtes Format ab", () => {
  const text = describeTimetableEntry({
    id: "e1",
    day: 0,
    start: "08:00",
    end: "09:30",
    title: "Mathe",
    room: "A 101",
  });
  assert.match(text, /Mathe/);
  assert.match(text, /08:00/);
  assert.match(text, /09:30/);
  assert.match(text, /A 101/);
});

test("Alo 1.270: Stundenplan-Speicherkey ist user-scoped (kein globales localStorage)", () => {
  const lib = read("src/lib/timetable.ts");
  assert.match(lib, /scopedStorageKey\(TIMETABLE_STORAGE_PREFIX, userId\)/);
  assert.match(lib, /TIMETABLE_STORAGE_PREFIX = "np-timetable"/);
  const key = timetableStorageKey("user-42");
  assert.match(key, /user-42/);
});

test("Alo 1.270: Stundenplan-Widget ist verdrahtet und ehrlich über lokale Speicherung", () => {
  const card = read("src/components/DashboardTimetableCard.tsx");
  assert.match(card, /DashboardTimetableCard/);
  assert.match(card, /loadTimetable|loadTimetableEntries/);
  assert.match(card, /Lokal/);
  // Formular mit Tag-/Zeit-/Raum-Feldern
  assert.match(card, /type="time"/);
  assert.match(card, /Titel/);

  // Verdrahtung: Katalog + TrainingDashboard + HomeDashboard
  const layout = read("src/lib/dashboard-layout.ts");
  assert.match(layout, /\{ id: "timetable", size: "md" \}/);
  const training = read("src/components/TrainingDashboard.tsx");
  assert.match(training, /case "timetable":/);
  const home = read("src/components/home/HomeDashboard.tsx");
  assert.match(home, /case "timetable":/);
  assert.match(home, /DashboardTimetableCard/);
});
