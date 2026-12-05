import assert from "node:assert/strict";
import test from "node:test";
import { homeDashboardDayOfYear } from "../src/lib/home-dashboard-date.ts";

test("Home-Hero bleibt am New-York-DST-Wechsel beim lokalen Kalenderdatum", () => {
  const previousTimezone = process.env.TZ;
  process.env.TZ = "America/New_York";
  try {
    // Der alte Millisekundenindex ergibt hier 304 statt des 305. Kalendertags.
    const fallbackMidnight = new Date(2026, 10, 1);
    assert.equal(fallbackMidnight.getTimezoneOffset(), 240);
    const oldIndex = Math.floor(
      (fallbackMidnight.getTime() - new Date(2026, 0, 0).getTime()) / 86_400_000,
    );
    assert.equal(oldIndex, 304);
    assert.equal(homeDashboardDayOfYear(fallbackMidnight), 305);

    const springForwardMidnight = new Date(2026, 2, 8);
    assert.equal(homeDashboardDayOfYear(springForwardMidnight), 67);
  } finally {
    if (previousTimezone === undefined) delete process.env.TZ;
    else process.env.TZ = previousTimezone;
  }
});

test("Home-Hero-Tagesindex berücksichtigt Jahresanfang und Schaltjahr korrekt", () => {
  assert.equal(homeDashboardDayOfYear(new Date(2026, 0, 1)), 1);
  assert.equal(homeDashboardDayOfYear(new Date(2024, 1, 29)), 60);
  assert.equal(homeDashboardDayOfYear(new Date(2024, 11, 31)), 366);
});
