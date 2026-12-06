import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { filterHomeAppLauncher } from "../src/lib/home-app-launcher";

const groups = [
  { id: "intelligence", label: "Alo Intelligence" },
  { id: "sport", label: "Fitness & Sport" },
  { id: "tools", label: "Werkzeuge & System" },
] as const;

const orderedTiles = [
  { id: "training", title: "Training & Gym", groupId: "sport" },
  { id: "mira", title: "Mira", groupId: "intelligence" },
  { id: "browser", title: "Browser", groupId: "tools" },
  { id: "nexus", title: "Nexus Chat", groupId: "intelligence" },
] as const;

function filter(
  options: Partial<{
    mode: "all" | "favorites" | "recent";
    categoryId: string;
    query: string;
    favoriteIds: readonly string[];
    recentIds: readonly string[];
  }> = {},
) {
  return filterHomeAppLauncher(orderedTiles, {
    mode: "all",
    categoryId: "all",
    query: "",
    favoriteIds: [],
    recentIds: [],
    groups,
    ...options,
  });
}

const ids = (result: ReturnType<typeof filter>) => result.flatMap((group) => group.tiles.map(({ id }) => id));

describe("Home-App-Bereiche", () => {
  it("zeigt alle Apps in der gespeicherten Reihenfolge und sucht ohne Beachtung der Großschreibung", () => {
    assert.deepEqual(ids(filter()), ["training", "mira", "browser", "nexus"]);
    assert.deepEqual(ids(filter({ query: "  mIrA " })), ["mira"]);
  });

  it("filtert nach Kategorien, ohne die Reihenfolge der passenden Apps zu ändern", () => {
    const result = filter({ categoryId: "intelligence" });
    assert.equal(result[0]?.label, "Alo Intelligence");
    assert.deepEqual(ids(result), ["mira", "nexus"]);
  });

  it("zeigt Favoriten in der gespeicherten App-Reihenfolge statt in einer neuen Sortierung", () => {
    const result = filter({ mode: "favorites", favoriteIds: ["browser", "mira"] });
    assert.equal(result[0]?.label, "Favoriten");
    assert.deepEqual(ids(result), ["mira", "browser"]);
  });

  it("sortiert zuletzt geöffnete Apps nach jüngster Nutzung und kombiniert Suche/Kategorie", () => {
    const result = filter({
      mode: "recent",
      recentIds: ["browser", "nexus", "mira", "entfernt"],
      categoryId: "intelligence",
    });
    assert.equal(result[0]?.label, "Zuletzt geöffnet");
    assert.deepEqual(ids(result), ["nexus", "mira"]);
    assert.deepEqual(
      ids(filter({ mode: "recent", recentIds: ["nexus", "mira"], query: "mira" })),
      ["mira"],
    );
  });

  it("liefert für veraltete Favoriten oder leere Recents keine nicht vorhandenen Apps", () => {
    assert.deepEqual(filter({ mode: "favorites", favoriteIds: ["entfernt"] }), []);
    assert.deepEqual(filter({ mode: "recent", recentIds: ["entfernt"] }), []);
  });
});
