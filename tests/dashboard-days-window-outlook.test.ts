import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import {
  countEntriesPerDay,
  countTimetableDays,
  describeWeekOutlook,
  todayTimetableWindow,
  type TimetableEntry,
} from "../src/lib/timetable";

const cardSource = readFileSync(
  new URL("../src/components/DashboardTimetableCard.tsx", import.meta.url),
  "utf8",
);
const weekCardSource = readFileSync(
  new URL("../src/components/DashboardWeekCard.tsx", import.meta.url),
  "utf8",
);

const entries: TimetableEntry[] = [
  { id: "a", day: 0, start: "08:00", end: "09:30", title: "Mathe" },
  { id: "b", day: 0, start: "10:00", end: "11:00", title: "Englisch" },
  { id: "c", day: 2, start: "14:00", end: "17:00", title: "Sport" },
];

describe("countTimetableDays (Alo 1.314)", () => {
  it("zählt echte verschiedene Tage mit Terminen", () => {
    assert.equal(countTimetableDays(entries), 2);
    assert.equal(countTimetableDays([]), 0);
  });
});

describe("todayTimetableWindow (Alo 1.316)", () => {
  const wednesday = new Date();
  wednesday.setFullYear(2026, 11, 9);
  wednesday.setHours(12, 0, 0, 0);

  it("liefert das echte heutige Fenster (9.12.2026 = Mittwoch)", () => {
    assert.deepEqual(todayTimetableWindow(entries, wednesday), { start: "14:00", end: "17:00" });
    assert.equal(
      todayTimetableWindow(
        entries.filter((entry) => entry.day !== 2),
        wednesday,
      ),
      null,
    );
  });
});

describe("describeWeekOutlook mit 7-Tage-Fälligkeiten (Alo 1.315)", () => {
  it("nennt 'fällig in 7 Tagen' nur wenn wirklich welche vorliegen", () => {
    assert.equal(
      describeWeekOutlook({
        upcomingCount: 2,
        openTasks: 1,
        overdueTasks: 0,
        doneToday: 0,
        dueWithinWeek: 3,
      }),
      "2 kommende Termine, 1 Aufgabe offen, 3 fällig in 7 Tagen",
    );
    assert.equal(
      describeWeekOutlook({
        upcomingCount: 1,
        openTasks: 0,
        overdueTasks: 0,
        doneToday: 0,
        dueWithinWeek: 0,
      }),
      "1 kommender Termin",
    );
  });
});

describe("Verdrahtung (Alo 1.314–1.316)", () => {
  it("Stundenplan zeigt die echte Tagesanzahl", () => {
    assert.match(cardSource, /countTimetableDays\(entries\)/);
    assert.match(cardSource, /\{entryDays\} \{entryDays === 1 \? "Tag" : "Tage"\}/);
  });

  it("visualisiert echte Tageszahlen mit einem dekorativen relativen Balken", () => {
    const dayCounts = countEntriesPerDay(entries);
    const maxDayCount = Math.max(1, ...dayCounts);

    assert.deepEqual(dayCounts, [2, 0, 1, 0, 0, 0, 0]);
    assert.deepEqual(
      dayCounts.map((count) => Math.round((count / maxDayCount) * 100)),
      [100, 0, 50, 0, 0, 0, 0],
    );
    assert.match(cardSource, /const maxEntriesPerDay = Math.max\(1, \.\.\.perDay\)/);
    assert.match(
      cardSource,
      /aria-hidden="true"\s+className="mt-1 h-1 w-full overflow-hidden rounded-full bg-muted\/70"/,
    );
    assert.match(
      cardSource,
      /width: `\$\{\(perDay\[index\] \/ maxEntriesPerDay\) \* 100\}%`/,
    );
    assert.match(cardSource, /className="text-xs font-bold tabular-nums">\{perDay\[index\]\}<\/span>/);
    assert.match(cardSource, /index === todayIdx/);
  });

  it("Wochenblick: heutiges Fenster + Outlook mit dueWithinWeek", () => {
    assert.match(weekCardSource, /todayTimetableWindow\(entries, now\)/);
    assert.match(weekCardSource, /Heute: \{todayWindow\.start\}–\{todayWindow\.end\} Uhr/);
    assert.match(weekCardSource, /dueWithinWeek: dueWeek/);
  });
});
