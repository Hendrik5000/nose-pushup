import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { doneDayChips, type DashboardTask } from "../src/lib/tasks";

const cardSource = readFileSync(
  new URL("../src/components/DashboardTasksCard.tsx", import.meta.url),
  "utf8",
);

function taskWithDoneAt(id: string, doneAt: string): DashboardTask {
  return {
    id,
    title: `Aufgabe ${id}`,
    done: true,
    doneAt,
  };
}

describe("doneDayChips (Alo 1.284)", () => {
  it("liefert 7 echte Tages-Chips, heute zuletzt und hervorgehoben", () => {
    const chips = doneDayChips([], "2026-12-09"); // Mittwoch
    assert.equal(chips.length, 7);
    assert.equal(chips[0].day, "2026-12-03");
    assert.equal(chips[0].label, "Do 3.12.");
    assert.equal(chips[6].day, "2026-12-09");
    assert.equal(chips[6].label, "Mi 9.12.");
    assert.equal(chips[6].isToday, true);
    for (const chip of chips.slice(0, 6)) {
      assert.equal(chip.isToday, false);
    }
  });

  it("zählt nur echte doneAt-Zeitstempel des jeweiligen Tages", () => {
    const tasks: DashboardTask[] = [
      taskWithDoneAt("a", "2026-12-09T14:35:00.000Z"),
      taskWithDoneAt("b", "2026-12-09T18:00:00.000Z"),
      taskWithDoneAt("c", "2026-12-04T09:00:00.000Z"),
      // Erledigt ohne Zeitstempel zählt ehrlich nirgends.
      { id: "d", title: "Alt", done: true },
    ];
    const chips = doneDayChips(tasks, "2026-12-09");
    assert.equal(chips[6].count, 2); // heute
    assert.equal(chips[1].count, 1); // 2026-12-04
    assert.equal(chips[0].count, 0);
    assert.equal(chips[2].count, 0);
  });

  it("ungültiges today -> ehrlich leere Liste, keine erfundenen Tage", () => {
    assert.deepEqual(doneDayChips([], "nicht-ein-datum"), []);
  });
});

describe("Aufgaben-Widget-Verdrahtung (Alo 1.284)", () => {
  it("visualisiert die echten Tageswerte als zugängliche, theme-farbige 7-Tage-Balken", () => {
    assert.match(cardSource, /grid grid-cols-7 gap-1\.5/);
    assert.match(cardSource, /Math\.max\(1, \.\.\.doneChips\.map\(\(chip\) => chip\.count\)\)/);
    assert.match(
      cardSource,
      /const barHeight = Math\.round\(\(chip\.count \/ doneChipsMax\) \* 100\)/,
    );
    assert.match(cardSource, /chip\.isToday\s*\?\s*"bg-primary"\s*:\s*"bg-chart-accent"/);
    assert.match(cardSource, /chip\.isToday \? "Heute" : chip\.label\.slice\(0, 2\)/);
    assert.match(
      cardSource,
      /<span className="sr-only">\s*\{chip\.label\}: \{chip\.count\} erledigt/,
    );
    assert.match(cardSource, /chip\.count > 0 && \(/);
  });

  it("das Widget rendert die 7-Tage-Erledigt-Chips aus der echten Lib", () => {
    assert.match(cardSource, /doneDayChips\(tasks, today\)/);
    assert.match(cardSource, /aria-label="Erledigt in den letzten 7 Tagen"/);
    assert.match(cardSource, /loaded && tasks\.length > 0 && doneChips\.length > 0/);
    assert.match(cardSource, /\{doneChipsTotal\} gesamt/);
    assert.match(cardSource, /chip\.isToday/);
  });

  it("zeigt die Kernzahlen als kompakte Karten und klappt erklärende Detailtexte ein", () => {
    assert.match(cardSource, /aria-label="Aufgaben-Kennzahlen"/);
    for (const label of ["Offen", "Erledigt", "Heute fällig", "Überfällig"]) {
      assert.ok(cardSource.includes(`>${label}</span>`), `Kennzahl muss sichtbar sein: ${label}`);
    }
    assert.match(cardSource, /<details className="mt-3/);
    assert.match(cardSource, /Weitere Einblicke/);
    assert.match(cardSource, /dueTodayList\.titles/);
    assert.match(cardSource, /overdue\.titles/);
  });
});
