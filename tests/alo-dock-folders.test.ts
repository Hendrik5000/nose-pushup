import { test } from "node:test";
import assert from "node:assert/strict";
import { ALO_DOCK_KEY, placeInAloDock } from "../src/lib/alo-dock";
import {
  ALO_DOCK_FOLDERS_KEY,
  readAloDockLayout,
  readAloDockReleaseState,
  migrateAloDockDefaults,
  serializeAloDockLayout,
  sanitizeAloDockLayout,
} from "../src/lib/alo-dock-folders";
import { scopeGta6Storage } from "../src/lib/gta6-progress";

const apps = new Set([
  "mira",
  "games",
  "nexus",
  "training",
  "health",
  "neonhain-city-drive",
  "settings",
]);
const games = { id: "folder:1", label: "Meine Spiele", apps: ["games", "nexus"] };

test("only new accounts receive the new defaults; previous and empty layouts are preserved", () => {
  assert.deepEqual(readAloDockLayout(null, apps), {
    pins: ["mira", "nexus", "neonhain-city-drive", "settings"],
    folders: [],
  });
  const saved = new Map<string, string>([[ALO_DOCK_KEY, '["health","nexus","mira"]']]);
  assert.deepEqual(readAloDockLayout({ getItem: (key) => saved.get(key) ?? null }, apps).pins, [
    "health",
    "nexus",
    "mira",
  ]);
  assert.deepEqual(readAloDockLayout({ getItem: () => "[]" }, apps).pins, []);
  saved.set(ALO_DOCK_FOLDERS_KEY, "{");
  assert.deepEqual(readAloDockLayout({ getItem: (key) => saved.get(key) ?? null }, apps).pins, [
    "health",
    "nexus",
    "mira",
  ]);
});

test("folder membership can only reference unique existing apps, never other folders", () => {
  assert.deepEqual(
    sanitizeAloDockLayout(
      {
        pins: ["folder:1", "mira", "folder:bad", "nexus", "training", "games"],
        folders: [
          {
            ...games,
            label: "  Meine Spiele ",
            apps: ["games", "games", "nexus", "folder:1", "missing", 42],
          },
          games,
          { id: "folder:bad", label: "Leer", apps: ["missing"] },
          { id: "health", label: "Shadow", apps: ["mira"] },
        ],
      },
      apps,
    ),
    { pins: ["folder:1", "mira", "nexus", "training"], folders: [games] },
  );
});

test("a full dock refuses new pins and still allows moving a pinned folder", () => {
  const valid = new Set([...apps, games.id, "folder:2"]);
  const pins = ["mira", "games", games.id, "health"];
  assert.deepEqual(placeInAloDock(pins, "folder:2", 1, valid), pins);
  assert.deepEqual(placeInAloDock(pins, games.id, 0, valid), [games.id, "mira", "games", "health"]);
});

test("an account's folders don't leak into another account or the legacy pins", () => {
  const data = new Map<string, string>();
  const adapter = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
  };
  const a = scopeGta6Storage(adapter, "test:A");
  const b = scopeGta6Storage(adapter, "test:B");
  assert.ok(a && b);
  a.setItem(ALO_DOCK_KEY, '["health"]');
  const layout = { pins: ["health", games.id], folders: [games] };
  a.setItem(ALO_DOCK_FOLDERS_KEY, JSON.stringify(layout));
  assert.deepEqual(readAloDockLayout(a, apps), layout);
  assert.deepEqual(readAloDockLayout(b, apps), {
    pins: ["mira", "nexus", "neonhain-city-drive", "settings"],
    folders: [],
  });
  assert.equal(a.getItem(ALO_DOCK_KEY), '["health"]');
});

test("older dashboard pins and folders resolve to Mira without changing existing pin order", () => {
  const legacy = '["health","dashboard","training","missing"]';
  assert.deepEqual(
    readAloDockLayout({ getItem: (key) => (key === ALO_DOCK_KEY ? legacy : null) }, apps).pins,
    ["health", "mira", "training"],
  );
  assert.deepEqual(
    sanitizeAloDockLayout(
      {
        pins: ["dashboard", "games", "mira", "folder:1"],
        folders: [{ id: "folder:1", label: "Meine Apps", apps: ["dashboard", "health"] }],
      },
      apps,
    ),
    {
      pins: ["games", "mira", "folder:1"],
      folders: [{ id: "folder:1", label: "Meine Apps", apps: ["mira", "health"] }],
    },
  );
});

test("an explicitly saved earlier default and empty v2 layout are not rewritten", () => {
  const earlier = { pins: ["mira", "games"], folders: [] };
  assert.deepEqual(
    readAloDockLayout(
      { getItem: (key) => (key === ALO_DOCK_FOLDERS_KEY ? JSON.stringify(earlier) : null) },
      apps,
    ),
    earlier,
  );
  const empty = { pins: [], folders: [games] };
  assert.deepEqual(
    readAloDockLayout(
      { getItem: (key) => (key === ALO_DOCK_FOLDERS_KEY ? JSON.stringify(empty) : null) },
      apps,
    ),
    empty,
  );
});

test("rollout resets existing docks once, preserves folders and keeps subsequent custom pins", () => {
  const values = new Map<string, string>([
    [ALO_DOCK_FOLDERS_KEY, JSON.stringify({ pins: ["health", games.id], folders: [games] })],
  ]);
  let writes = 0;
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      writes++;
      values.set(key, value);
    },
  };
  const expected = { pins: ["mira", "nexus", "neonhain-city-drive", "settings"], folders: [games] };
  assert.deepEqual(readAloDockReleaseState(storage, apps), {
    layout: expected,
    resetPending: true,
  });
  assert.equal(writes, 0);
  assert.deepEqual(migrateAloDockDefaults(storage, apps), expected);
  assert.equal(writes, 1);
  assert.equal(migrateAloDockDefaults(storage, apps), null);
  assert.equal(writes, 1);
  const customized = { pins: [], folders: [games] };
  storage.setItem(ALO_DOCK_FOLDERS_KEY, serializeAloDockLayout(customized));
  assert.deepEqual(readAloDockReleaseState(storage, apps), {
    layout: customized,
    resetPending: false,
  });
  assert.equal(migrateAloDockDefaults(storage, apps), null);
  assert.equal(writes, 2);
});

test("rollout is independently scoped to existing accounts, including legacy and empty docks", () => {
  const values = new Map<string, string>();
  const adapter = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  };
  const a = scopeGta6Storage(adapter, "test:A");
  const b = scopeGta6Storage(adapter, "test:B");
  assert.ok(a && b);
  a.setItem(ALO_DOCK_KEY, '["health"]');
  b.setItem(ALO_DOCK_FOLDERS_KEY, JSON.stringify({ pins: [], folders: [games] }));
  assert.deepEqual(migrateAloDockDefaults(a, apps)?.pins, [
    "mira",
    "nexus",
    "neonhain-city-drive",
    "settings",
  ]);
  assert.equal(readAloDockReleaseState(b, apps).resetPending, true);
  assert.deepEqual(migrateAloDockDefaults(b, apps)?.folders, [games]);
  assert.equal(migrateAloDockDefaults(a, apps), null);
  assert.equal(migrateAloDockDefaults(b, apps), null);
});

test("blocked storage is not written, and failure to persist leaves a retryable session reset", () => {
  let writes = 0;
  const blocked = {
    getItem: () => {
      throw Error("blocked");
    },
    setItem: () => {
      writes++;
    },
  };
  assert.equal(migrateAloDockDefaults(blocked, apps), null);
  assert.equal(writes, 0);
  const unreadableWrite = {
    getItem: () => null,
    setItem: () => {
      throw Error("blocked");
    },
  };
  assert.ok(migrateAloDockDefaults(unreadableWrite, apps));
  assert.equal(readAloDockReleaseState(unreadableWrite, apps).resetPending, true);
});
