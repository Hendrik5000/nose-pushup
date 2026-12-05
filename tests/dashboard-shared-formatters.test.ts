import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { formatDayKey } from "../src/lib/timetable";
import { formatDoneTimeLocal } from "../src/lib/tasks";

const tasksSource = readFileSync(
  new URL("../src/components/DashboardTasksCard.tsx", import.meta.url),
  "utf8",
);
const weekSource = readFileSync(
  new URL("../src/components/DashboardWeekCard.tsx", import.meta.url),
  "utf8",
);

describe("formatDayKey (Alo 1.341)", () => {
  it("bildet echte lokale YYYY-MM-DD-Schl\u00fcssel", () => {
    assert.equal(formatDayKey(new Date(2026, 11, 9)), "2026-12-09");
    assert.equal(formatDayKey(new Date(2026, 0, 3)), "2026-01-03");
  });
  it("bleibt bei Monats-/Jahresgrenzen ehrlich lokal", () => {
    assert.equal(formatDayKey(new Date(2026, 11, 31)), "2026-12-31");
    assert.equal(formatDayKey(new Date(2027, 0, 1)), "2027-01-01");
  });
});

describe("formatDoneTimeLocal (Alo 1.342)", () => {
  it("formatiert echte Zeitstempel ehrlich lokal (HH:MM)", () => {
    assert.equal(formatDoneTimeLocal("2026-12-09T14:35:00"), "14:35");
    assert.equal(formatDoneTimeLocal("2026-12-09T08:05:00"), "08:05");
  });
  it("liefert f\u00fcr ung\u00fcltige Stempel ehrlich einen leeren String", () => {
    assert.equal(formatDoneTimeLocal("kein-datum"), "");
  });
});

describe("Verdrahtung (Alo 1.341\u20131.342)", () => {
  it("beide Widgets nutzen den zentralen Tages-Schl\u00fcssel, das Widget die Lib-Uhrzeit", () => {
    assert.match(tasksSource, /setToday\(formatDayKey\(new Date\(\)\)\)/);
    assert.match(weekSource, /formatDayKey\(now\)/);
    assert.match(tasksSource, /formatDoneTimeLocal\(task\.doneAt\)/);
    assert.doesNotMatch(tasksSource, /function formatDoneTime\(/);
    assert.doesNotMatch(weekSource, /nowDate\.getFullYear\(\)/);
  });
});
