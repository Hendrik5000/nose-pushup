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

function findTaskButton(pattern: RegExp) {
  const button = (tasksSource.match(/<button\b[\s\S]*?<\/button>/g) ?? []).find((markup) =>
    pattern.test(markup),
  );
  assert.ok(button, `Expected a task button matching ${pattern}`);
  return button;
}

describe("44px-Touchziele für Dashboard-Aufgaben", () => {
  it("hält Filter, Checkbox und Task-Aktionen mindestens 44px groß", () => {
    assert.match(findTaskButton(/removeDoneTasks\(tasks\)/), /min-h-11/);
    assert.match(findTaskButton(/key=\{option\.id\}/), /min-h-11/);
    assert.match(findTaskButton(/onClick=\{saveEdit\}/), /min-h-11/);
    assert.match(findTaskButton(/onClick=\{cancelEdit\}/), /min-h-11|size-11/);
    assert.match(findTaskButton(/startEdit\(task\)/), /min-h-11/);
    assert.match(findTaskButton(/removeTask\(tasks, task\.id\)/), /size-11/);
    assert.match(
      tasksSource,
      /<label className="flex size-11 shrink-0 cursor-pointer items-center justify-center">\s*<input\s+type="checkbox"/,
    );
  });
});
