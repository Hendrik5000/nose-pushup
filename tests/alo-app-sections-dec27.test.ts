import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  aloAppSection,
  filterAloAppsForAccess,
  groupAloApps,
  suggestAloDockFolders,
} from "../src/lib/alo-app-sections.ts";

test("groups actual visible apps by clear categories in a fixed order, without adding or removing any", () => {
  const apps = [
    "mira",
    "nexus",
    "neonhain-city-drive",
    "training",
    "exercises",
    "gta6",
    "sport",
    "marketplace",
    "games",
    "darts",
    "tools",
    "postfach",
    "settings",
    "health",
    "programs",
    "calisthenics",
    "run",
    "season",
    "battle",
    "battle-league",
    "leaderboard",
    "clubs",
    "alarm",
  ].map((id) => ({ id, label: id }));
  const groups = groupAloApps(apps);
  assert.deepEqual(
    groups.map((g) => g.label),
    [
      "KI & Kommunikation",
      "Training & Gesundheit",
      "Wettkampf & Sport",
      "Spiele",
      "Alltag & Einstellungen",
    ],
  );
  assert.deepEqual(
    groups[3].apps.map((a) => a.id),
    ["games", "neonhain-city-drive", "gta6", "darts"],
  );
  assert.equal(groups[1].apps.length, 6);
  assert.equal(groups[2].apps.length, 6);
  assert.deepEqual(
    groups.flatMap((g) => g.apps.map((a) => a.id)).sort(),
    apps.map((a) => a.id).sort(),
  );
  assert.equal(groups[0].apps[0], apps[0]);
});

test("filtered results never invent entries, empty sections disappear and unknown future apps remain findable", () => {
  assert.deepEqual(groupAloApps([]), []);
  const groups = groupAloApps([{ id: "sport" }, { id: "future-app" }]);
  assert.deepEqual(
    groups.map((g) => g.id),
    ["compete", "other"],
  );
  assert.equal(aloAppSection("health").id, "sports");
  assert.equal(aloAppSection("games").id, "games");
  assert.equal(aloAppSection("darts").id, "games");
  assert.equal(aloAppSection("future-app").id, "other");
});

test("admin-only apps stay hidden until the authenticated role check grants library access", () => {
  const apps = [{ id: "games" }, { id: "darts", adminOnly: true }];
  assert.deepEqual(
    filterAloAppsForAccess(apps, false).map((app) => app.id),
    ["games"],
  );
  assert.deepEqual(
    filterAloAppsForAccess(apps, true).map((app) => app.id),
    ["games", "darts"],
  );
});

test("grouped app library and dock folder chooser preserve original access guards and pin/save actions", () => {
  const shell = readFileSync("src/components/alo/AloMobileShell.tsx", "utf8");
  const editor = readFileSync("src/components/alo/AloDockFolderEditor.tsx", "utf8");
  assert.match(shell, /groupAloApps\(visible\.filter\(\(app\) => !app\.adminOnly\)\)/);
  assert.match(shell, /\{adminApps\.map\(\(app\) => libraryTile\(app\)\)\}/);
  assert.match(shell, /filterAloAppsForAccess\(apps, canSeeAdmin\)/);
  assert.match(shell, /href: "\/tools\?game=darts"/);
  assert.match(shell, /adminOnly: true/);
  assert.match(shell, /aloAppSection\(id\).label/);
  assert.match(shell, /aria-labelledby=\{\x60alo-library-section-\$\{section.id\}\x60\}/);
  assert.match(shell, /section.apps.map\(\(app\)/);
  assert.match(shell, /library && libraryAccess === "granted"/);
  assert.match(shell, /visible.length === 0 && !showAdmin && !showLeitstelle/);
  assert.match(shell, /onPointerDown=\{\(e\) => grab\(e, app.id\)\}/);
  assert.match(editor, /groupAloApps\(apps\)/);
  assert.match(editor, /onSave\(draft\)/);
  assert.match(editor, /draft.apps.includes\(app.id\)/);
});

test("sport and game folder suggestions are editable drafts, not automatic changes to pins or existing folders", () => {
  const apps = [{ id: "sport" }, { id: "games" }, { id: "mira" }, { id: "neonhain-city-drive" }];
  const existing = [{ label: "Mein Spieleordner", apps: ["neonhain-city-drive", "games"] }];
  const suggestions = suggestAloDockFolders(apps, existing);
  assert.deepEqual(suggestions, [{ label: "Wettkampf & Sport", apps: ["sport"] }]);
  suggestions[0].apps.push("test");
  assert.deepEqual(existing, [
    { label: "Mein Spieleordner", apps: ["neonhain-city-drive", "games"] },
  ]);
  assert.equal(apps.length, 4);
  assert.deepEqual(
    suggestAloDockFolders(apps, [...existing, { label: "Wettkampf & Sport", apps: ["mira"] }]),
    [],
  );
  const editor = readFileSync("src/components/alo/AloDockFolderEditor.tsx", "utf8");
  assert.match(editor, /onClick=\{\(\) => setDraft\(suggestion\)\}/);
  assert.match(editor, /onSave\(draft\)/);
});

test("Mira uses one original theme-colored mark in the dock, its library and page heads", () => {
  const shell = readFileSync("src/components/alo/AloMobileShell.tsx", "utf8");
  const mark = readFileSync("src/components/mira/MiraMark.tsx", "utf8");
  assert.match(mark, /viewBox="0 0 24 24"/);
  assert.match(readFileSync("src/components/mira/mira-mark.css", "utf8"), /from var\(--primary\)/);
  assert.match(mark, /aria-hidden="true"/);
  assert.doesNotMatch(mark, /https?:|<image|<script/);
  assert.match(shell, /app.id === "mira" \? <MiraMark/);
  assert.equal((shell.match(/<DockAppIcon app=\{app\}/g) ?? []).length, 2);
  assert.match(shell, /<AppIcon id=\{app.id\} Icon=/);
});
