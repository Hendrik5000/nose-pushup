import { test } from "node:test";
import assert from "node:assert/strict";
import { ALO_DOCK_KEY, placeInAloDock } from "../src/lib/alo-dock";
import {
  ALO_DOCK_FOLDERS_KEY,
  readAloDockLayout,
  sanitizeAloDockLayout,
} from "../src/lib/alo-dock-folders";
import { scopeGta6Storage } from "../src/lib/gta6-progress";

const apps = new Set(["mira", "games", "nexus", "training", "health"]);
const games = { id: "folder:1", label: "Meine Spiele", apps: ["games", "nexus"] };

test("only new accounts receive the new defaults; previous and empty layouts are preserved", () => {
  assert.deepEqual(readAloDockLayout(null, apps), { pins: ["mira", "games"], folders: [] });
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
  assert.deepEqual(readAloDockLayout(b, apps), { pins: ["mira", "games"], folders: [] });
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
