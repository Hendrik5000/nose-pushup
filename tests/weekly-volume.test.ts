import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { getWeeklyVolumeBuckets } from "../src/lib/training-dates.ts";
import {
  getCompletedWeekComparison,
  getWeeklyVolumeChartMetrics,
} from "../src/lib/weekly-volume-chart.ts";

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

test("Chartmetriken zählen Nullwochen und schließen die laufende Woche vom Bestwert aus", () => {
  const buckets = [0, 20, 0, 40, 0, 10, 0, 100].map((reps) => ({ reps }));
  const metrics = getWeeklyVolumeChartMetrics(buckets);

  assert.equal(metrics.maxReps, 100);
  assert.equal(metrics.totalReps, 170);
  assert.equal(metrics.average, 21);
  assert.equal(metrics.bestCompletedReps, 40);
  assert.equal(metrics.middleScaleReps, 50);
  assert.equal(metrics.middleScaleY, 61);
  assert.equal(metrics.runningWeekIndex, 7);
  assert.ok(Math.abs(metrics.averageY - 90.58) < 1e-9);

  const empty = getWeeklyVolumeChartMetrics(Array.from({ length: 8 }, () => ({ reps: 0 })));
  assert.equal(empty.average, 0);
  assert.equal(empty.bestCompletedReps, 0);
  assert.equal(empty.averageY, 112);
  assert.equal(empty.middleScaleReps, 0);
  assert.equal(empty.middleScaleY, 112);

  const oddMaximum = getWeeklyVolumeChartMetrics([{ reps: 3 }]);
  assert.equal(oddMaximum.middleScaleReps, 2);
  assert.equal(oddMaximum.middleScaleY, 112 - (2 / 3) * 102);
});

test("Wochenvergleich nutzt die zwei letzten abgeschlossenen Wochen, nie die laufende", () => {
  const buckets = (reps: number[]) =>
    reps.map((value, index) => ({ label: `Woche ${index + 1}`, reps: value }));

  assert.deepEqual(getCompletedWeekComparison(buckets([12, 0, 40, 999])), {
    earlier: { label: "Woche 2", reps: 0 },
    latest: { label: "Woche 3", reps: 40 },
    delta: 40,
  });
  assert.equal(getCompletedWeekComparison(buckets([12, 50, 0, 999]))?.delta, -50);
  assert.equal(getCompletedWeekComparison(buckets([12, 20, 20, 999]))?.delta, 0);
  assert.equal(getCompletedWeekComparison(buckets([12, 20])), null);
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
  assert.match(card, /Echte Einträge · Nullwochen zählen im Durchschnitt mit/);
  assert.match(card, /Nullwochen/);
  // Zugängliches SVG-Chart mit Zusammenfassung statt Deko
  assert.match(card, /role="img"/);
  assert.match(card, /aria-label=\{`Wochen-Volumen: \$\{totalReps\}/);
  assert.match(card, /bucketBarTitle\(bucket\)/);
  assert.match(card, /<div className="sr-only">\s*<table>/);
  assert.match(card, /<caption>/);
  assert.match(card, /<th scope="col">Wiederholungen<\/th>/);
  assert.match(card, /<td>\{bucket\.sessions\}<\/td>/);
  assert.match(card, /aria-label="Wochen-Kennzahlen"/);
  assert.match(card, /className="alo-stat-grid mt-4"/);
  assert.match(
    card,
    /title="Diese Woche"\s+value=\{`\$\{runningWeek\.reps\.toLocaleString\("de-DE"\)\} Wdh\.`\}/,
  );
  assert.match(
    card,
    /title="8-Wochen-Ø"\s+value=\{`\$\{average\.toLocaleString\("de-DE"\)\} Wdh\.`\}/,
  );
  assert.match(
    card,
    /title="Beste Woche"\s+value=\{`\$\{bestCompletedReps\.toLocaleString\("de-DE"\)\} Wdh\.`\}/,
  );
  assert.match(card, /samples: buckets\.map\(\(bucket\) => bucket\.reps\)/);
  const stats = read("src/components/alo/AloStatsCard.tsx");
  assert.match(stats, /<dt className="alo-stat-card-title">/);
  assert.match(stats, /<dd className="alo-stat-card-value">\{value\}<\/dd>/);
  assert.match(stats, /role="img" aria-label=\{trend.label\}/);
  const css = read("src/components/alo/alo-stats-card.css");
  assert.match(css, /repeat\(auto-fit, minmax\(min\(100%, 7.5rem\), 1fr\)\)/);
  assert.match(css, /prefers-reduced-motion: no-preference/);
  assert.match(css, /html:not\(\[data-alo-motion="reduced"\]\)/);
  assert.match(css, /background: var\(--background\)/);
  // Laufende Woche bleibt voll, abgeschlossene Bestwert-Wochen erhalten den Theme-Akzent.
  assert.match(card, /isRunningWeek\s*\?\s*"fill-primary"/);
  assert.match(card, /isBestCompletedWeek\s*\?\s*"fill-chart-accent"/);
  assert.match(card, /:\s*"fill-primary\/45"/);
});

test("Der Wochenchart zeigt den Durchschnitt als zugängliche Akzent-Referenzlinie", () => {
  const card = read("src/components/WeeklyVolumeCard.tsx");
  const chart = read("src/lib/weekly-volume-chart.ts");
  assert.match(chart, /const averageY =/);
  assert.match(chart, /maxReps > 0/);
  assert.match(card, /y1=\{averageY\}/);
  assert.match(card, /y2=\{averageY\}/);
  assert.match(card, /className="stroke-chart-accent"/);
  assert.match(card, /strokeDasharray="4 4"/);
  assert.match(card, /Die gestrichelte Linie zeigt diesen Durchschnitt/);
  assert.match(card, /Ø \{average\} Wdh\. pro Woche/);
});

test("Das Home-Chart erklärt Skala und Farbakzente für abgeschlossene Wochen", () => {
  const card = read("src/components/WeeklyVolumeCard.tsx");
  const chart = read("src/lib/weekly-volume-chart.ts");
  assert.match(chart, /const bestCompletedReps = Math\.max\(0, \.\.\.buckets\.slice\(0, -1\)/);
  assert.match(card, /bestCompletedReps > 0 && bucket\.reps === bestCompletedReps/);
  assert.match(card, /fill-chart-accent/);
  assert.match(card, /className="size-2 rounded-sm bg-chart-accent"/);
  assert.match(card, /border-chart-accent/);
  assert.match(card, /stroke-border\/50/);
  assert.match(card, /maxReps > 1/);
  assert.match(card, /Skalenwerte links zeigen Wiederholungen/);
  assert.match(card, /aria-label="Diagrammlegende"/);
  assert.match(card, /Stärkster abgeschlossener Wochenwert/);
  assert.match(card, /fontSize="18"/);
  assert.match(card, /middleScaleReps/);
  assert.match(read("src/lib/weekly-volume-chart.ts"), /left: 60/);
  assert.match(
    read("src/styles.css"),
    /--color-chart-accent: color-mix\(in srgb, var\(--accent\) 50%, var\(--foreground\)\)/,
  );
});

test("Das Home-Chart ergänzt einen farbigen und textlich erklärten Zwei-Wochen-Vergleich", () => {
  const card = read("src/components/WeeklyVolumeCard.tsx");
  assert.match(card, /getCompletedWeekComparison\(buckets\)/);
  assert.match(card, /Vergleich der letzten abgeschlossenen Wochen/);
  assert.match(card, /Letzte abgeschlossene Wochen/);
  assert.match(card, /bg-chart-accent/);
  assert.match(card, /bg-primary/);
  assert.match(card, /aria-hidden="true" className="h-1\.5 rounded-full bg-muted\/70"/);
  assert.match(card, /Wdh\. gegenüber davor/);
  assert.match(card, /Unverändert/);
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
