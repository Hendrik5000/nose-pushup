import assert from "node:assert/strict";
import { test } from "node:test";
import {
  adventUnlocked,
  berlinMidnight,
  easterSunday,
  eggPositions,
  normalizeSeasonProgress,
  seasonAt,
  seasonCountdown,
  seasonRefreshDelay,
  seasonsForYear,
  upcomingSeasons,
} from "../src/lib/season-events";

test("Berlin calendar has recurring, non-overlapping seasonal windows including DST", () => {
  assert.deepEqual(easterSunday(2027), { month: 3, day: 28 });
  assert.deepEqual(easterSunday(2028), { month: 4, day: 16 });
  assert.deepEqual(easterSunday(2024), { month: 3, day: 31 });
  const [newYear, easter, christmas] = seasonsForYear(2027);
  assert.equal(easter.starts, Date.parse("2027-03-21T00:00:00+01:00"));
  assert.equal(easter.ends, Date.parse("2027-03-30T00:00:00+02:00"));
  assert.equal(seasonAt(easter.starts - 1), null);
  assert.equal(seasonAt(easter.starts)?.key, "easter-2027");
  assert.equal(seasonAt(easter.ends - 1)?.key, "easter-2027");
  assert.equal(seasonAt(easter.ends), null);
  assert.equal(christmas.starts, Date.parse("2027-12-01T00:00:00+01:00"));
  assert.equal(christmas.ends, Date.parse("2027-12-27T00:00:00+01:00"));
  assert.equal(seasonAt(christmas.ends)?.key, "new-year-2028");
  assert.equal(seasonAt(newYear.starts - 1)?.key, "christmas-2026");
  assert.equal(seasonAt(newYear.starts)?.key, "new-year-2027");
  assert.equal(seasonAt(newYear.ends), null);
  assert.equal(berlinMidnight(2027, 3, 29), Date.parse("2027-03-29T00:00:00+02:00"));
  assert.deepEqual(
    upcomingSeasons(newYear.ends).map(({ key }) => key),
    ["easter-2027", "christmas-2027", "new-year-2028"],
  );
});

test("Advent doors, New Year countdown and idle timer use exact event time", () => {
  const [newYear, , christmas] = seasonsForYear(2027);
  const midnight = newYear.midnight!;
  assert.equal(seasonCountdown(midnight - 10000, newYear), "00:10");
  assert.equal(seasonCountdown(midnight, newYear), "2027");
  assert.equal(seasonRefreshDelay(midnight - 501, newYear), 501);
  assert.equal(adventUnlocked(christmas.starts - 1, christmas), 0);
  assert.equal(adventUnlocked(berlinMidnight(2027, 12, 5), christmas), 5);
  assert.equal(adventUnlocked(christmas.ends - 1, christmas), 24);
  assert.equal(adventUnlocked(christmas.ends, christmas), 0);
  assert.equal(seasonAt(NaN), null);
  assert.ok(seasonRefreshDelay(newYear.ends, null) <= 86400000);
});

test("Egg hunt is stable per year, six distinct valid fields; progress cannot exceed a board", () => {
  const eggs = eggPositions(2027);
  assert.equal(eggs.length, 6);
  assert.equal(new Set(eggs).size, 6);
  assert.ok(eggs.every((position) => position >= 0 && position < 16));
  assert.deepEqual(eggPositions(2027), eggs);
  assert.notDeepEqual(eggPositions(2028), eggs);
  assert.deepEqual(normalizeSeasonProgress([1, 1, -1, 12, "2", 3.5, 0], 5), [0, 1]);
});
