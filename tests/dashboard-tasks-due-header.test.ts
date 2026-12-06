import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(path, "utf-8");

test("Alo 1.282: Aufgaben-Kopf zeigt echte Fälligkeits-Zählung — nur wahre Anteile", () => {
  const card = read("src/components/DashboardTasksCard.tsx");
  // Echte Zählung über countTasksDue mit dem echten heutigen Datum
  assert.match(card, /countTasksDue\(tasks, today\)/);
  // "heute fällig" in Signalfarbe, nur wenn > 0
  assert.match(card, /dueCounts\.dueToday > 0/);
  assert.match(card, /Heute fällig/);
  // "überfällig" in Warnfarbe, nur wenn > 0
  assert.match(card, /dueCounts\.overdue > 0/);
  assert.match(card, /überfällig/);
});
