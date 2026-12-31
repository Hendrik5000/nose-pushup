import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  parseTimetableEntries,
  upcomingTimetableSlots,
  type TimetableEntry,
} from "../src/lib/timetable";
import { parseTasks, taskCounts } from "../src/lib/tasks";

const read = (path: string) => readFileSync(path, "utf-8");

function fixedNow(): Date {
  // Mittwoch, 16:45 lokale Zeit — bewusst mitten im Nachmittag.
  const now = new Date();
  now.setFullYear(2026, 11, 9); // 9. Dezember 2026 ist ein Mittwoch
  now.setHours(16, 45, 0, 0);
  return now;
}

const entries: TimetableEntry[] = [
  { id: "tt-early", day: 2, start: "09:00", end: "10:00", title: "Früh (heute, vorbei)" },
  { id: "tt-running", day: 2, start: "16:30", end: "17:30", title: "Läuft jetzt" },
  { id: "tt-later", day: 2, start: "19:00", end: "20:00", title: "Heute später" },
  { id: "tt-tomorrow", day: 3, start: "08:00", end: "09:00", title: "Morgen früh" },
  { id: "tt-nextweek", day: 0, start: "10:00", end: "11:00", title: "Nächste Woche Montag" },
];

test("Alo 1.274: upcomingTimetableSlots — läuft-Status, Vorbei übersprungen, ehrliche Labels", () => {
  const slots = upcomingTimetableSlots(entries, fixedNow());

  // Die beendete heutige Stunde fehlt, die laufende ist mit "running" geführt.
  assert.equal(
    slots.some((slot) => slot.entry.id === "tt-early"),
    false,
    "beendete heutige Stunde wird übersprungen",
  );
  const running = slots.find((slot) => slot.entry.id === "tt-running");
  assert.ok(running);
  assert.equal(running!.status, "running");
  assert.equal(running!.label, "Heute · 9.12.");

  // Reihenfolge: heute laufend, heute später, morgen, dann über den Wochenrand.
  assert.deepEqual(
    slots.map((slot) => slot.entry.id),
    ["tt-running", "tt-later", "tt-tomorrow", "tt-nextweek"],
  );
  assert.equal(slots[1]!.status, "upcoming");
  assert.equal(slots[2]!.label, "Morgen · 10.12.");
  assert.equal(
    slots[3]!.label,
    "Montag · 14.12.",
    "über den Wochenrand hinweg ehrlich benannt — mit echtem Datum",
  );

  // Die Daten liegen wirklich in der Zukunft bzw. laufen jetzt (nichts gerundet oder erfunden).
  const now = fixedNow().getTime();
  for (const slot of slots) {
    if (slot.status === "running") {
      assert.ok(slot.date.getTime() <= now, `Slot ${slot.entry.id} läuft jetzt`);
    } else {
      assert.ok(slot.date.getTime() >= now - 60_000, `Slot ${slot.entry.id} liegt in der Zukunft`);
    }
  }
});

test("Alo 1.274: leere Liste und Unbekannte Eingaben bleiben ehrlich leer", () => {
  assert.deepEqual(upcomingTimetableSlots([], fixedNow()), []);
  // Unvollständige Einträge werden vorher durch parseTimetableEntries verworfen —
  // die Funktion selbst vertraut auf die validierte Struktur.
  const raw = parseTimetableEntries([{ title: "Ohne Tag/Zeit" }]);
  assert.deepEqual(upcomingTimetableSlots(raw, fixedNow()), []);
});

test("Alo 1.274: taskCounts zählt echt und unveränderlich", () => {
  const tasks = parseTasks([
    { id: "task-open-1", title: "Offen" },
    { id: "task-done-1", title: "Fertig", done: true },
    { id: "task-open-2", title: "Offen 2" },
  ]);
  assert.deepEqual(taskCounts(tasks), { open: 2, done: 1, total: 3 });
  assert.deepEqual(taskCounts([]), { open: 0, done: 0, total: 0 });
});

test("Alo 1.274: Verdrahtung — Wochenblick-Widget im Katalog, Union, Standard und beiden Dashboards", () => {
  const layout = read("src/lib/dashboard-layout.ts");
  const layoutTest = read("tests/dashboard-layout.test.ts");
  const dashboard = read("src/components/TrainingDashboard.tsx");
  const home = read("src/components/home/HomeDashboard.tsx");

  assert.match(layout, /"week"/, "WidgetId-Union enthält week");
  assert.match(
    layout,
    /id: "week",\s*\n\s*label: "Wochenblick",\s*\n\s*description: "Kommende Termine und offene Aufgaben auf einen Blick",/,
    "Katalog-Eintrag",
  );
  assert.match(layout, /\{ id: "week", size: "md" \}/, "DEFAULT_LAYOUT enthält week");
  assert.match(layoutTest, /"week",/, "Test-Sync-Liste enthält week");

  assert.match(
    dashboard,
    /import \{ DashboardWeekCard \} from "@\/components\/DashboardWeekCard";/,
  );
  assert.match(
    dashboard,
    /case "week":\s*\n\s*return userId \? wrap\(<DashboardWeekCard userId=\{userId\} \/>, size\) : null;/,
  );

  assert.match(home, /"week"/);
  assert.match(home, /import \{ DashboardWeekCard \} from "@\/components\/DashboardWeekCard";/);
  assert.match(
    home,
    /case "week":\s*\n\s*return \{\s*body: <DashboardWeekCard userId=\{userId\} \/>,\s*hasRenderableContent: true\s*\};/,
  );
});

test("Alo 1.274: Aufgaben-Widget hat ehrliche Filter mit aria-pressed und leeren Ansichten", () => {
  const card = read("src/components/DashboardTasksCard.tsx");
  assert.match(card, /aria-pressed=\{filter === option\.id\}/);
  assert.match(card, /TASK_FILTERS/);
  assert.match(card, /Alles abgehakt! Keine offenen Aufgaben\./);
  assert.match(
    card,
    /Noch nichts erledigt — hake eine Aufgabe ab, wenn sie fertig ist\./,
    "leere Erledigt-Ansicht wird ehrlich benannt",
  );
  // Filter verändern nichts an der gespeicherten Liste — persist bleibt an echte Aktionen gebunden
  assert.match(card, /setFilter\(option\.id\)/);
  assert.match(card, /const filtered = useMemo\(/);
});

test("Alo 1.274: Wochenblick-Widget bleibt ehrlich — lokaler Stundenplan und gemeinsame Aufgaben", () => {
  const card = read("src/components/DashboardWeekCard.tsx");
  assert.match(card, /Lokal auf diesem Gerät gespeichert/);
  assert.match(card, /keine Cloud-Synchronisation/);
  // Beide echten Quellen sind verdrahtet, nichts wird geschätzt
  assert.match(card, /readTimetable\(storage, userId\)/);
  assert.match(card, /readDashboardTaskViews\(userId\)/);
  assert.match(card, /subscribeDashboardTasks\(refresh\)/);
  assert.match(card, /taskCounts\(tasks\)/);
  assert.match(card, /hidden/, "+X weitere wird ehrlich benannt statt still zu schneiden");
});
