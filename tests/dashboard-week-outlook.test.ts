import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { describeWeekOutlook } from "../src/lib/timetable";

const weekCardSource = readFileSync(
  new URL("../src/components/DashboardWeekCard.tsx", import.meta.url),
  "utf8",
);

describe("describeWeekOutlook (Alo 1.286)", () => {
  it("nennt nur wahre Teile — leere Teile werden ehrlich weggelassen", () => {
    assert.equal(
      describeWeekOutlook({
        upcomingCount: 3,
        openTasks: 2,
        overdueTasks: 1,
        doneToday: 4,
      }),
      "3 kommende Termine, 2 Aufgaben offen, 1 überfällig, 4 heute erledigt",
    );
    assert.equal(
      describeWeekOutlook({ upcomingCount: 1, openTasks: 0, overdueTasks: 0, doneToday: 0 }),
      "1 kommender Termin",
    );
    assert.equal(
      describeWeekOutlook({ upcomingCount: 0, openTasks: 1, overdueTasks: 0, doneToday: 0 }),
      "1 Aufgabe offen",
    );
    assert.equal(
      describeWeekOutlook({ upcomingCount: 0, openTasks: 0, overdueTasks: 2, doneToday: 0 }),
      "2 überfällig",
    );
  });

  it("leerer Zustand ist ehrlich benannt, nicht still weg", () => {
    assert.equal(
      describeWeekOutlook({ upcomingCount: 0, openTasks: 0, overdueTasks: 0, doneToday: 0 }),
      "Keine offenen Termine oder Aufgaben.",
    );
  });

  it("Singular/Plural stimmt zu den echten Zählungen", () => {
    assert.equal(
      describeWeekOutlook({ upcomingCount: 1, openTasks: 1, overdueTasks: 0, doneToday: 1 }),
      "1 kommender Termin, 1 Aufgabe offen, 1 heute erledigt",
    );
  });
});

describe("Wochenblick-Verdrahtung (Alo 1.286)", () => {
  it("das Widget rendert die Zusammenfassung als sr-only Paragraph", () => {
    assert.match(weekCardSource, /describeWeekOutlook\(\{/);
    assert.match(weekCardSource, /upcomingCount: slots\.length/);
    assert.match(weekCardSource, /openTasks: counts\.open/);
    assert.match(weekCardSource, /overdueTasks: due\.overdue/);
    assert.match(weekCardSource, /className="sr-only">\{outlook\}/);
  });
});
