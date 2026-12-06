import assert from "node:assert/strict";
import test from "node:test";

import { formatAloCalendarDayLabel } from "../src/lib/alo-calendar-day.ts";

test("compact calendar labels stay aligned across a month and year boundary", () => {
  const dates = Array.from({ length: 7 }, (_, index) => new Date(2026, 11, 30 + index, 12));

  assert.deepEqual(
    dates.map((date) => formatAloCalendarDayLabel(date)),
    [
      { dayOfMonth: 30, weekday: "Mi" },
      { dayOfMonth: 31, weekday: "Do" },
      { dayOfMonth: 1, weekday: "Fr" },
      { dayOfMonth: 2, weekday: "Sa" },
      { dayOfMonth: 3, weekday: "So" },
      { dayOfMonth: 4, weekday: "Mo" },
      { dayOfMonth: 5, weekday: "Di" },
    ],
  );
});
