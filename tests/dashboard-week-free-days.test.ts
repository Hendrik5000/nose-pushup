import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import {
  describeSlotsDaySpread,
  freeUpcomingDays,
  slotsTomorrowCount,
  weekendSlotsCount,
} from "../src/lib/timetable";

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

describe("Widget-Verdrahtung (Alo 1.337\u20131.340)", () => {
  it("zeigt Verteilung, Morgen, Wochenende und terminfreie Tage", () => {
    assert.match(weekSource, /describeSlotsDaySpread\(slots\)/);
    assert.match(weekSource, /Morgen: \{tomorrowCount\}/);
    assert.match(weekSource, /Am Wochenende:/);
    assert.match(weekSource, /Terminfrei in den n\u00e4chsten 7 Tagen:/);
    assert.match(weekSource, /freeUpcomingDays\(slots, now\)/);
  });
});
