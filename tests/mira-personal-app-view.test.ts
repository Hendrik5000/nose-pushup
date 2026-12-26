import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { personalAppView, personalAppInstalledDate } from "../src/lib/mira-personal-app-view.ts";

const apps = [
  { id: 1, name: "Übung 10", installedAt: "2026-12-25T10:00:00Z" },
  { id: 2, name: "Große Übung 2", installedAt: "2026-12-26T10:00:00Z" },
  { id: 3, name: "Spiel", installedAt: "invalid" },
  { id: 4, name: "Übung 2", installedAt: "2026-12-25T10:00:00Z" },
];
test("multi-term local search with umlauts and sharp s", () => {
  assert.deepEqual(
    personalAppView(apps, "grosse ubung", "recent").map((a) => a.id),
    [2],
  );
  assert.deepEqual(personalAppView(apps, "missing", "name"), []);
});
test("date-sort keeps invalid dates last and numeric names sorted deterministically", () => {
  assert.deepEqual(
    personalAppView(apps, "", "recent").map((a) => a.id),
    [2, 4, 1, 3],
  );
  assert.deepEqual(
    personalAppView(apps, "ubung", "name").map((a) => a.id),
    [2, 4, 1],
  );
  assert.deepEqual(
    apps.map((a) => a.id),
    [1, 2, 3, 4],
  );
  assert.equal(personalAppInstalledDate("invalid"), "Datum unbekannt");
});
test("actual panel restricts visible app rows and filter state to active account", () => {
  const source = readFileSync("src/components/mira/MiraPersonalAppsPanel.tsx", "utf8");
  assert.match(source, /appsState\.userId === userId \? appsState\.items : \[\]/);
  assert.match(source, /view\.userId === userId \? view\.query : ""/);
  assert.match(source, /personalAppView\(apps, query, sort\)/);
  assert.match(source, /displayedApps\.map\(\(app\)/);
  assert.ok(source.includes('setView({ userId, query: "", sort: "recent" })'));
  assert.ok(source.includes("downloadMiraAppFile(app.manifest)"));
});
