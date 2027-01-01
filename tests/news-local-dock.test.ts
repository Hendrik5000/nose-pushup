import assert from "node:assert/strict";
import { test } from "node:test";
import { getAloOwner, getAloOwnerEpoch, setAloOwner } from "../src/lib/alo-store";
import { ALO_DOCK_DEFAULTS } from "../src/lib/alo-dock";
import {
  dockLocalStorageKey,
  dockSnapshotToStorage,
  validDockAccountSnapshot,
  validLocalNewsDockSnapshot,
  type DockAccountSnapshot,
} from "../src/lib/dock-account-snapshot";
import {
  clearNewsLocalDock,
  newsLocalDockKey,
  readNewsLocalDock,
  usesLocalOnlyDockApps,
  writeNewsLocalDock,
} from "../src/lib/news-local-dock";
import { scopedStorageKey } from "../src/integrations/supabase/backendScope";
import { MARKETPLACE_CATALOG, MARKETPLACE_AUTHOR_ACTIONS } from "../src/lib/marketplace";
import { isBuiltInMarketplaceApp } from "../src/lib/marketplace-availability";
import { EMPTY_HOME_APP_HUB_SETTINGS, toggleHomeAppFavorite } from "../src/lib/home-app-hub";
import { planMiraPointerSteps } from "../src/lib/mira-computer-use";
import { rankAloSearch } from "../src/lib/alo-search-ranking";
import {
  toggleSearchFavorite,
  resolveSearchFavorites,
  readSearchFavorites,
} from "../src/lib/alo-search-favorites";

const original: DockAccountSnapshot = {
  pins: [...ALO_DOCK_DEFAULTS],
  folders: [],
  profiles: { separate: false, phone: null, wide: null, named: [] },
};
const news: DockAccountSnapshot = {
  pins: ["mira", "news", "folder:1"],
  folders: [{ id: "folder:1", label: "Lesen", apps: ["news", "browser"] }],
  profiles: {
    separate: true,
    phone: ["news"],
    wide: ["folder:1"],
    named: [{ id: "p:reading", name: "Lesen", pins: ["news"] }],
  },
};
function memory() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
    removeItem: (key: string) => {
      data.delete(key);
    },
  };
}

test("News has an ordinary local app identity and Spotlight favorite without adding authored permissions", () => {
  const plugin = MARKETPLACE_CATALOG.find((item) => item.id === "alo-news")!;
  assert.ok(plugin);
  assert.equal(plugin.category, "app");
  assert.equal(plugin.icon, "news");
  assert.deepEqual(plugin.action, { type: "navigate", to: "/news" });
  assert.equal(isBuiltInMarketplaceApp(plugin), true);
  assert.deepEqual(toggleHomeAppFavorite(EMPTY_HOME_APP_HUB_SETTINGS, "news").favorites, ["news"]);
  assert.deepEqual(planMiraPointerSteps("Öffne Alo News"), [
    { kind: "open", label: "Alo News", route: "/news" },
  ]);
  assert.equal(
    MARKETPLACE_AUTHOR_ACTIONS.some((action) => action.id === "route:/news"),
    false,
  );
  const hit = {
    id: plugin.id,
    title: plugin.name,
    text: plugin.description,
    path: "/news",
    source: "App · Marketplace",
  };
  assert.deepEqual(rankAloSearch([hit], "Neuigkeiten"), [hit]);
  const storage = memory();
  const result = toggleSearchFavorite(storage, "a", hit, [hit]);
  assert.deepEqual(resolveSearchFavorites(result.keys, [hit]), [hit]);
  assert.deepEqual(readSearchFavorites(storage, "b", [hit]), []);
  assert.deepEqual(toggleSearchFavorite(storage, "b", hit, [hit]).keys, result.keys);
  toggleSearchFavorite(storage, "a", hit, [hit]);
  assert.deepEqual(readSearchFavorites(storage, "a", [hit]), []);
  assert.deepEqual(readSearchFavorites(storage, "b", [hit]), result.keys);
});

test("News local layouts validate every pin/folder/profile without changing the existing cloud layout", () => {
  const prior = getAloOwner();
  const storage = memory();
  try {
    setAloOwner("a");
    const epoch = getAloOwnerEpoch();
    storage.setItem(dockLocalStorageKey("a"), dockSnapshotToStorage(original));
    assert.equal(validDockAccountSnapshot(news), false);
    assert.equal(validLocalNewsDockSnapshot(news), true);
    assert.equal(validLocalNewsDockSnapshot({ ...news, pins: ["https://example.test"] }), false);
    assert.equal(usesLocalOnlyDockApps(news), true);
    assert.equal(usesLocalOnlyDockApps({ ...original, folders: news.folders }), true);
    assert.equal(usesLocalOnlyDockApps(original), false);
    assert.equal(writeNewsLocalDock("a", epoch, news, storage), true);
    assert.deepEqual(readNewsLocalDock("a", epoch, storage), news);
    assert.equal(storage.getItem(dockLocalStorageKey("a")), dockSnapshotToStorage(original));
    assert.equal(newsLocalDockKey("a"), scopedStorageKey("alo-local-news-dock-v1", "a"));
    assert.notEqual(
      newsLocalDockKey("a"),
      scopedStorageKey("alo-local-news-dock-v1", "a", "supabase:another"),
    );
    setAloOwner("b");
    assert.equal(readNewsLocalDock("a", epoch, storage), null);
    assert.equal(readNewsLocalDock("b", getAloOwnerEpoch(), storage), null);
    assert.equal(clearNewsLocalDock("a", epoch, storage), false);
    setAloOwner("a");
    assert.equal(writeNewsLocalDock("a", epoch, original, storage), false);
    assert.equal(writeNewsLocalDock("a", getAloOwnerEpoch(), original, storage), true);
    assert.deepEqual(readNewsLocalDock("a", getAloOwnerEpoch(), storage), original);
    assert.equal(clearNewsLocalDock("a", getAloOwnerEpoch(), storage), true);
    assert.equal(readNewsLocalDock("a", getAloOwnerEpoch(), storage), null);
    assert.equal(storage.getItem(dockLocalStorageKey("a")), dockSnapshotToStorage(original));
    storage.setItem(newsLocalDockKey("a"), "malformed");
    assert.equal(writeNewsLocalDock("a", getAloOwnerEpoch(), news, storage), false);
    assert.equal(storage.getItem(newsLocalDockKey("a")), "malformed");
  } finally {
    setAloOwner(prior);
  }
});
