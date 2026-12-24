import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  addLocalDays,
  countUniqueGymDays,
  localDateFromKey,
  localDayKey,
  mondayFirstMonthGrid,
  gymDayInMonth,
  gymDateJump,
  mondayWeekRange,
  monthDayRange,
} from "../../../src/apps/training/gym-calendar.ts";

test("month range and Monday-first grid include leap day and pad calendar weeks", () => {
  const february = new Date(2024, 1, 15, 12);
  assert.deepEqual(monthDayRange(february), { startDay: "2024-02-01", endDay: "2024-02-29" });
  const grid = mondayFirstMonthGrid(february);
  assert.equal(grid.length, 42);
  assert.equal(grid[0], null); // February 1, 2024 was Thursday.
  assert.equal(grid[3], "2024-02-01");
  assert.equal(grid[31], "2024-02-29");
  assert.equal(grid.filter((day) => day !== null).length, 29);
});

test("Sunday and Monday fall into the same Monday-to-Sunday week", () => {
  assert.deepEqual(mondayWeekRange(new Date(2024, 0, 7, 23, 30)), {
    startDay: "2024-01-01",
    endDay: "2024-01-07",
  });
  assert.deepEqual(mondayWeekRange(new Date(2024, 0, 8, 0, 1)), {
    startDay: "2024-01-08",
    endDay: "2024-01-14",
  });
});

test("month and week helpers handle year transitions", () => {
  assert.deepEqual(monthDayRange(new Date(2025, 0, 12, 12)), {
    startDay: "2025-01-01",
    endDay: "2025-01-31",
  });
  assert.deepEqual(mondayWeekRange(new Date(2024, 11, 31, 12)), {
    startDay: "2024-12-30",
    endDay: "2025-01-05",
  });
});

test("local keys remain stable across DST and never shift through UTC", () => {
  const previousTimezone = process.env.TZ;
  process.env.TZ = "America/Los_Angeles";
  try {
    const lateLocalDay = new Date(2025, 2, 8, 23, 45);
    assert.equal(localDayKey(lateLocalDay), "2025-03-08");
    const afterSpringForward = addLocalDays(lateLocalDay, 2);
    assert.equal(localDayKey(afterSpringForward), "2025-03-10");
    assert.equal(afterSpringForward.getHours(), 12);
    assert.equal(localDayKey(localDateFromKey("2025-03-09")!), "2025-03-09");
    assert.equal(localDateFromKey("2025-02-29"), null);
  } finally {
    if (previousTimezone === undefined) delete process.env.TZ;
    else process.env.TZ = previousTimezone;
  }
});

test("visit frequency counts unique valid days within inclusive bounds only", () => {
  assert.equal(
    countUniqueGymDays(
      ["2024-01-01", "2024-01-01", "2024-01-07", "2024-01-08", "2024-02-30", "bad"],
      "2024-01-01",
      "2024-01-07",
    ),
    2,
  );
});

test("selected day clamps on month change and remains a real local day across years", () => {
  assert.equal(gymDayInMonth("2024-03-31", new Date(2024, 1, 1, 12)), "2024-02-29");
  assert.equal(gymDayInMonth("2025-03-31", new Date(2025, 1, 1, 12)), "2025-02-28");
  assert.equal(gymDayInMonth("2025-12-31", new Date(2026, 0, 1, 12)), "2026-01-31");
  assert.equal(gymDayInMonth("2026-01-31", new Date(2025, 11, 1, 12)), "2025-12-31");
});

test("direct date jump validates bounds, leap days and the current month", () => {
  const today = "2026-12-24";
  for (const [day, expected] of [
    ["2000-01-01", "2000-01-01"],
    ["2024-02-29", "2024-02-01"],
    ["2026-12-31", "2026-12-01"],
  ]) {
    assert.equal(localDayKey(gymDateJump(day, today)!), expected);
  }
  for (const day of ["1999-12-31", "2025-02-29", "2027-01-01", "", "2026-2-2", "invalid"]) {
    assert.equal(gymDateJump(day, today), null);
  }
  assert.equal(gymDateJump("2026-01-01", "bad"), null);
});

test("date jump changes only local browsing date, even near year and DST boundaries", () => {
  assert.equal(localDayKey(gymDateJump("2026-01-01", "2026-01-02")!), "2026-01-01");
  const march = gymDateJump("2025-03-30", "2025-04-01")!;
  assert.equal(march.getHours(), 12);
  assert.equal(localDayKey(march), "2025-03-01");
});

test("date entry confirms before changing visible day and never writes a visit", () => {
  const component = readFileSync("src/components/GymVisitCalendar.tsx", "utf8");
  const handler = component.slice(
    component.indexOf("const jumpToDate ="),
    component.indexOf("return (\n    <section"),
  );
  assert.match(handler, /if \(busyRef.current\) return;/);
  assert.match(handler, /if \(!next\) \{\s*setDateError\(true\);\s*return;/);
  assert.match(handler, /setMonth\(next\);\s*setSelectedDay\(dateDraft\);/);
  assert.doesNotMatch(handler, /setGymVisit|toggleVisit/);
  assert.match(
    component,
    /onSubmit=\{\(event\) => \{\s*event.preventDefault\(\);\s*jumpToDate\(\);/,
  );
});
