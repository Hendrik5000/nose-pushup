import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import {
  busiestUpcomingDay,
  parseTimetableEntries,
  upcomingTimetableSlots,
} from "../src/lib/timetable";

const weekCardSource = readFileSync(
  new URL("../src/components/DashboardWeekCard.tsx", import.meta.url),
  "utf8",
);
const cardSource = readFileSync(
  new URL("../src/components/DashboardTasksCard.tsx", import.meta.url),
  "utf8",
);

describe("busiestUpcomingDay (Alo 1.311)", () => {
  const now = new Date();
  now.setFullYear(2026, 11, 9); // Mittwoch, 16:45
  now.setHours(16, 45, 0, 0);

  it("findet aus den echten Slots den Tag mit den meisten kommenden Terminen", () => {
    const entries = parseTimetableEntries([
      { id: "a", day: 0, start: "08:00", end: "09:00", title: "Montag 1" },
      { id: "b", day: 0, start: "10:00", end: "11:00", title: "Montag 2" },
      { id: "c", day: 3, start: "08:00", end: "09:00", title: "Donnerstag" },
    ]);
    const slots = upcomingTimetableSlots(entries, now);
    const best = busiestUpcomingDay(slots);
    assert.ok(best);
    assert.equal(best.count, 2);
    assert.equal(best.date.getDay(), 1); // Montag
  });

  it("Gleichstand: der frühere Tag gewinnt; ohne Slots ehrlich null", () => {
    const entries = parseTimetableEntries([
      { id: "a", day: 4, start: "08:00", end: "09:00", title: "Freitag" },
      { id: "b", day: 3, start: "08:00", end: "09:00", title: "Donnerstag" },
    ]);
    const best = busiestUpcomingDay(upcomingTimetableSlots(entries, now));
    assert.ok(best);
    assert.equal(best.date.getDay(), 4); // Donnerstag (früher)
    assert.equal(busiestUpcomingDay([]), null);
  });
});

describe("Verdrahtung (Alo 1.311–1.313)", () => {
  it("Wochenblick: echte 7-Tage-Verteilung + Aufgaben-Progressbar bleiben sichtbar", () => {
    assert.match(weekCardSource, /upcomingTimetableWeekCounts\(slots, now\)/);
    assert.match(weekCardSource, /Termine pro Tag in den nächsten sieben Tagen/);
    assert.doesNotMatch(weekCardSource, /Vollster Tag:/);
    assert.match(weekCardSource, /role="progressbar"/);
    assert.match(weekCardSource, /aria-valuenow=\{counts\.done\}/);
    assert.match(weekCardSource, /\(counts\.done \/ counts\.total\) \* 100/);
  });

  it("Aufgaben-Widget: ehrlicher Alles-erledigt-Zustand mit echter Zahl", () => {
    assert.match(cardSource, /tasks\.length > 0 && open === 0/);
    assert.match(cardSource, /Alle \{tasks\.length\}/);
    assert.match(cardSource, /role="status"/);
  });
});
