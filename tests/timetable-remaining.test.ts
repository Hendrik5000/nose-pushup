import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { minutesRemaining, parseTimetableEntries, type TimetableEntry } from "../src/lib/timetable";

const read = (path: string) => readFileSync(path, "utf-8");

function nowAt(day: number, hour: number, minute: number): Date {
  const now = new Date();
  // Auf einen echten Mittwoch (2 im Montag-Index) mappen, unabhängig vom heutigen Tag:
  // Wir bauen ein Datum und rechnen auf Mittwoch um.
  const currentDay = (now.getDay() + 6) % 7;
  now.setDate(now.getDate() + (day - currentDay));
  now.setHours(hour, minute, 0, 0);
  return now;
}

const entry: TimetableEntry = { id: "tt-r", day: 2, start: "16:30", end: "17:30", title: "Läuft" };

test("Alo 1.280: minutesRemaining rechnet echt — laufend, davor, danach, anderer Tag", () => {
  // 16:45 → 45 Minuten verbleiben (17:30 end)
  assert.equal(minutesRemaining(entry, nowAt(2, 16, 45)), 45);
  // 17:29 → eine Minute verbleibt (aufrundend, nie "0" behaupten)
  assert.equal(minutesRemaining(entry, nowAt(2, 17, 29)), 1);
  // Vor der Stunde / nach der Stunde → ehrlich null
  assert.equal(minutesRemaining(entry, nowAt(2, 16, 29)), null);
  assert.equal(minutesRemaining(entry, nowAt(2, 17, 30)), null);
  // Anderer Tag → null
  assert.equal(minutesRemaining(entry, nowAt(0, 16, 45)), null);
  assert.equal(minutesRemaining(entry, nowAt(3, 16, 45)), null);
});

test("Alo 1.280: Verdrahtung — verbleibende Zeit in beiden Widgets mit 30s-Ticker", () => {
  const timetableCard = read("src/components/DashboardTimetableCard.tsx");
  const week = read("src/components/DashboardWeekCard.tsx");
  const lib = read("src/lib/timetable.ts");

  assert.match(lib, /export function minutesRemaining/);
  assert.match(lib, /entryEndMinutes\(entry\) - minutes/);

  // Stundenplan: Badge-Zusatz "noch X min" nur für die laufende Stunde
  assert.match(
    timetableCard,
    /remaining=\{\s*slot\.current\?\.id === entry\.id \? minutesRemaining\(entry, now\) : null\s*\}/,
  );
  assert.match(timetableCard, /noch \{remaining\} min/);

  // Wochenblick: gleiche ehrliche Angabe im Jetzt-Hero
  assert.match(week, /minutesRemaining\(slot\.current, now\)/);
  assert.match(week, /noch \{remaining\} min/);
});
