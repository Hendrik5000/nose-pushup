import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const tasksSource = readFileSync(
  new URL("../src/components/DashboardTasksCard.tsx", import.meta.url),
  "utf8",
);
const weekSource = readFileSync(
  new URL("../src/components/DashboardWeekCard.tsx", import.meta.url),
  "utf8",
);

describe("Als-Nächstes-Hero mit echter Endzeit (Alo 1.343)", () => {
  it("zeigt Start-Ende-Spanne im Als-Nächstes-Hero", () => {
    assert.match(weekSource, /\{nextUp\.entry\.start\}\u2013\{nextUp\.entry\.end\}/);
  });
});

describe("Heute-erledigt-Kopfzähler (Alo 1.344)", () => {
  it("zählt echte doneAt-Stempel des heutigen Tags in den Kopf", () => {
    assert.match(tasksSource, /countTasksDoneOn\(tasks, today\)/);
    assert.match(tasksSource, /heute erledigt/);
  });
});

describe("Fälligkeits-Tooltip (Alo 1.345)", () => {
  it("nennt das echte Langformat als title", () => {
    assert.match(tasksSource, /formatDueLong\(task\.due\)/);
    assert.match(tasksSource, /Überfällig seit \$\{formatDueLong\(task\.due\)\}/);
  });
});

describe("Filter-Chips mit echter Anzahl (Alo 1.346)", () => {
  it("hat aria-label mit der echten Anzahl je Filter", () => {
    assert.match(
      tasksSource,
      /aria-label=\{[\s\S]*?\$\{option\.label\} \(\$\{option\.id === "all" \? tasks\.length : option\.id === "open" \? open : done\}/,
    );
  });
});
