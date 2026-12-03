import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { getWeeklyVolumeBuckets } from "../src/lib/training-dates.ts";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("Acht ehrliche Wochen-Buckets: laufende Woche zuletzt, Grenzen Montag-basiert", () => {
  // Mittwoch, 10.01.2024 — laufende Woche: 08.01.–15.01.
  const now = new Date(2024, 0, 10, 12);
  const buckets = getWeeklyVolumeBuckets([], 8, now);
  assert.equal(buckets.length, 8);
  assert.equal(buckets[0]?.startDay, "2023-11-20");
  assert.equal(buckets[buckets.length - 1]?.startDay, "2024-01-08");
  assert.equal(buckets[buckets.length - 1]?.endDayExclusive, "2024-01-15");
  // Leere Wochen bleiben als ehrliche Nullwochen im Chart
  assert.ok(buckets.every((bucket) => bucket.reps === 0 && bucket.sessions === 0));
  // Lesbares deutsches Bereichs-Label
  assert.equal(buckets[buckets.length - 1]?.label, "08.01.–14.01.");
});

test("Nur echte Einträge zählen: Binning über Wochen, ungültige Werte werden ignoriert", () => {
  const now = new Date(2024, 0, 10, 12);
  const lastWeek = new Date(2024, 0, 3, 9).toISOString();
  const oldWeek = new Date(2023, 10, 27, 9).toISOString(); // vor dem 8-Wochen-Fenster
  const records = [
    { count: 40, created_at: new Date(2024, 0, 8, 7).toISOString() }, // laufende Woche
    { count: 60, created_at: new Date(2024, 0, 9, 20).toISOString() }, // laufende Woche
    { count: 25, created_at: lastWeek },
    { count: 999, created_at: oldWeek }, // fällt aus dem Fenster
    { count: null, created_at: new Date(2024, 0, 8, 8).toISOString() }, // zählt 0
    { count: -5, created_at: new Date(2024, 0, 8, 9).toISOString() }, // wird ignoriert
    { count: 12, created_at: "kein-datum" }, // wird ignoriert
    { count: 30, created_at: null }, // wird ignoriert
  ];
  const buckets = getWeeklyVolumeBuckets(records, 8, now);
  const running = buckets[buckets.length - 1];
  assert.equal(running?.reps, 100); // null und -5 zählen keine Wiederholungen
  // Konvention wie countTrainingWeekSessions: jeder echt gespeicherte Eintrag
  // (auch mit count null) ist ein Eintrag; ohne Datum zählt nicht.
  assert.equal(running?.sessions, 4);
  const previous = buckets[buckets.length - 2];
  assert.equal(previous?.reps, 25);
  assert.equal(previous?.sessions, 1);
  const old = buckets.find((bucket) => bucket.startDay === "2023-11-20");
  assert.equal(old?.reps, 0); // Eintrag vor dem Fenster bleibt draußen
});

test("Die Karte holt echte Einträge und bleibt in jedem Zustand ehrlich", () => {
  const card = read("src/components/WeeklyVolumeCard.tsx");
  // Echte Datenquelle: Supabase workouts, nur Push-ups, Zeitfenster real
  assert.match(card, /from\("workouts"\)/);
  assert.match(card, /\.eq\("exercise_id", "pushup"\)/);
  assert.match(card, /\.eq\("user_id", userId\)/);
  assert.match(card, /\.gte\("created_at", horizon\.toISOString\(\)\)/);
  // Ehrliche Zustände statt erfundener Balken
  assert.match(card, /Verlauf gerade nicht verf\u00fcgbar/);
  assert.match(card, /Noch keine Eintr\u00e4ge in den letzten \{WEEKS_SHOWN\} Wochen/);
  assert.match(card, /die laufende Woche ist/);
  assert.match(card, /Nullwochen/);
  // Zugängliches SVG-Chart mit Zusammenfassung statt Deko
  assert.match(card, /role="img"/);
  assert.match(card, /aria-label=\{`Wochen-Volumen: \$\{totalReps\}/);
  assert.match(card, /<title>\{bucketBarTitle\(bucket\)\}<\/title>/);
  // Vorherige Woche gedimmt, laufende Woche voll — keine Fake-Unterscheidung
  assert.match(card, /index === buckets\.length - 1 \? "fill-primary" : "fill-primary\/45"/);
});

test("Das Widget ist im Katalog, im Dashboard und im Layout-Test verdrahtet", () => {
  const layout = read("src/lib/dashboard-layout.ts");
  assert.match(layout, /id: "weeklyVolume"/);
  assert.match(layout, /Wochen-Volumen/);
  assert.match(layout, /aus echten Eintr\u00e4gen/);
  const dashboard = read("src/components/TrainingDashboard.tsx");
  assert.match(dashboard, /import \{ WeeklyVolumeCard \} from "@\/components\/WeeklyVolumeCard"/);
  assert.match(dashboard, /case "weeklyVolume":/);
  assert.match(dashboard, /<WeeklyVolumeCard userId=\{userId\} \/>/);
  // Der Katalog-Pin kennt das neue Widget (Erweiterung, kein Entfernen)
  const layoutTest = read("tests/dashboard-layout.test.ts");
  assert.match(layoutTest, /"weeklyVolume",/);
});
