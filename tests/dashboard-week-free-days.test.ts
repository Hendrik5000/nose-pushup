import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import {
  describeSlotsDaySpread,
  freeUpcomingDays,
  slotsTomorrowCount,
  upcomingTimetableWeekCounts,
  weekendSlotsCount,
} from "../src/lib/timetable";
import { formatAloCalendarDayLabel } from "../src/lib/alo-calendar-day.ts";

const weekSource = readFileSync(
  new URL("../src/components/DashboardWeekCard.tsx", import.meta.url),
  "utf8",
);

// Mittwoch, 9.12.2026, 12:00 (day 2 \u2014 NICHT Donnerstag!).
const wednesday = new Date(2026, 11, 9, 12, 0, 0, 0);

const slots = [
  { date: new Date(2026, 11, 10, 8, 0, 0, 0) }, // Donnerstag
  { date: new Date(2026, 11, 10, 10, 0, 0, 0) }, // Donnerstag (2. Termin)
  { date: new Date(2026, 11, 12, 9, 0, 0, 0) }, // Samstag
  { date: new Date(2026, 11, 14, 8, 0, 0, 0) }, // Montag
];

describe("slotsTomorrowCount (Alo 1.337)", () => {
  it("z\u00e4hlt echte Vorschau-Termine von morgen", () => {
    assert.equal(slotsTomorrowCount(slots, wednesday), 2);
    assert.equal(slotsTomorrowCount([], wednesday), 0);
  });
});

describe("freeUpcomingDays (Alo 1.338)", () => {
  it("nennt echte Kalendertage ohne Termine (inkl. heute)", () => {
    const free = freeUpcomingDays(slots, wednesday);
    // Frei: Mi 9., Fr 11., So 13., Di 15. (Do 2, Sa 1, Mo 1 Termin; 7-Tage-
    // Fenster ab heute = 9. bis 15.12.).
    assert.equal(free.length, 4);
    assert.deepEqual(
      free.map((day) => day.getDate()),
      [9, 11, 13, 15],
    );
  });
  it("ohne Eintr\u00e4ge sind alle 7 Tage ehrlich frei", () => {
    assert.equal(freeUpcomingDays([], wednesday).length, 7);
  });
});

describe("weekendSlotsCount (Alo 1.339)", () => {
  it("z\u00e4hlt echte Samstag-/Sonntags-Termine", () => {
    assert.equal(weekendSlotsCount(slots), 1);
    assert.equal(weekendSlotsCount([]), 0);
  });
});

describe("describeSlotsDaySpread (Alo 1.340)", () => {
  it("nennt die echte Anzahl unterschiedlicher Tage", () => {
    assert.equal(describeSlotsDaySpread(slots), "Termine an 3 Tagen");
    assert.equal(describeSlotsDaySpread([]), "Termine an 0 Tagen");
  });
});

describe("upcomingTimetableWeekCounts", () => {
  it("liefert heute plus sechs weitere echte lokale Kalendertage mit korrekten Zählungen", () => {
    const days = upcomingTimetableWeekCounts(slots, wednesday);
    assert.deepEqual(
      days.map(({ date, count }) => [date.getDate(), count]),
      [
        [9, 0],
        [10, 2],
        [11, 0],
        [12, 1],
        [13, 0],
        [14, 1],
        [15, 0],
      ],
    );
    assert.equal(days.length, 7);
    assert.equal(wednesday.getHours(), 12, "die Eingabezeit wird nicht verändert");
  });

  it("hält Termine außerhalb des 7-Tage-Fensters heraus und zeigt leere Tage", () => {
    const outside = [...slots, { date: new Date(2026, 11, 16, 8, 0, 0, 0) }];
    const outsideWindowTotal = upcomingTimetableWeekCounts(outside, wednesday).reduce(
      (sum, day) => sum + day.count,
      0,
    );
    assert.equal(outsideWindowTotal, 4);
    assert.deepEqual(
      upcomingTimetableWeekCounts([], wednesday).map(({ count }) => count),
      [0, 0, 0, 0, 0, 0, 0],
    );
  });

  it("keeps compact calendar labels aligned across the year boundary", () => {
    const days = upcomingTimetableWeekCounts(
      [{ date: new Date(2027, 0, 1, 9) }],
      new Date(2026, 11, 30, 12),
    );

    assert.deepEqual(
      days.map(({ date, count }) => [formatAloCalendarDayLabel(date), count]),
      [
        [{ dayOfMonth: 30, weekday: "Mi" }, 0],
        [{ dayOfMonth: 31, weekday: "Do" }, 0],
        [{ dayOfMonth: 1, weekday: "Fr" }, 1],
        [{ dayOfMonth: 2, weekday: "Sa" }, 0],
        [{ dayOfMonth: 3, weekday: "So" }, 0],
        [{ dayOfMonth: 4, weekday: "Mo" }, 0],
        [{ dayOfMonth: 5, weekday: "Di" }, 0],
      ],
    );
    assert.match(weekSource, /formatAloCalendarDayLabel\(date\)/);
    assert.match(weekSource, /\{dayOfMonth\}[\s\S]*?\{key === today \? "Heute" : weekday\}/);
  });
});

describe("Widget-Verdrahtung", () => {
  it("zeigt ein zugängliches 7-Tage-Diagramm statt mehrfacher Textzusammenfassungen", () => {
    assert.match(weekSource, /upcomingTimetableWeekCounts\(slots, now\)/);
    assert.match(
      weekSource,
      /role="group"[\s\S]*?Termine pro Tag in den n\u00e4chsten sieben Tagen/,
    );
    assert.match(weekSource, /<button[\s\S]*?aria-pressed=\{dayKey === key\}/);
    assert.match(weekSource, /bg-primary/);
    assert.match(
      weekSource,
      /aria-hidden="true"[\s\S]*?text-foreground\/80[\s\S]*?\{dayOfMonth\}[\s\S]*?\{key === today \? "Heute" : weekday\}/,
    );
    assert.doesNotMatch(weekSource, /Morgen: \{tomorrowCount\}/);
    assert.doesNotMatch(weekSource, /Am Wochenende:/);
    assert.doesNotMatch(weekSource, /Terminfrei in den n\u00e4chsten 7 Tagen:/);
  });
});
