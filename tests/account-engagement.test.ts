import test from "node:test";
import assert from "node:assert/strict";
import { setAloOwner } from "../src/lib/alo-store";
import { exportLocalData, importLocalData, type StorageLike } from "../src/lib/local-store";
import {
  readEngagement,
  writeEngagement,
  engagementKey,
  hasLegacyEngagement,
} from "../src/lib/private-engagement";
import {
  countAppOpen,
  startGameSession,
  normalizeMarketplaceExtras,
  normalizeGameExtras,
  toggleWatchlist,
} from "../src/lib/extras-stores";
import { scopedStorageKey } from "../src/integrations/supabase/backendScope";

function memory(): StorageLike {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    key: (i) => [...values.keys()][i] ?? null,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
    removeItem: (key) => {
      values.delete(key);
    },
  };
}
test("marketplace and game history are scoped by account, including backup", () => {
  const storage = memory();
  const old = JSON.stringify({ watchlist: ["private-app"], openCounts: { "private-app": 3 } });
  storage.setItem("alo-local:marketplace-extras", old);
  storage.setItem(
    "alo-local:game-extras",
    JSON.stringify({
      lastPlayed: { chess: new Date().toISOString() },
      sessionCounts: { chess: 3 },
    }),
  );
  try {
    setAloOwner("a");
    assert.ok(hasLegacyEngagement("marketplace-extras", storage));
    assert.deepEqual(readEngagement("marketplace-extras", "a", storage), {
      watchlist: [],
      openCounts: {},
    });
    assert.deepEqual(readEngagement("game-extras", "a", storage), {
      lastPlayed: {},
      sessionCounts: {},
    });
    assert.ok(
      writeEngagement(
        "marketplace-extras",
        "a",
        { watchlist: ["chess"], openCounts: { chess: 1 } },
        storage,
      ),
    );
    assert.ok(
      writeEngagement(
        "game-extras",
        "a",
        startGameSession({ lastPlayed: {}, sessionCounts: {} }, "chess"),
        storage,
      ),
    );
    const backup = exportLocalData(storage);
    assert.equal(Object.keys(backup.entries).length, 2);
    setAloOwner("b");
    assert.deepEqual(readEngagement("marketplace-extras", "b", storage), {
      watchlist: [],
      openCounts: {},
    });
    assert.deepEqual(readEngagement("game-extras", "b", storage), {
      lastPlayed: {},
      sessionCounts: {},
    });
    assert.equal(importLocalData(backup, storage).skipped, 2);
    const foreign =
      scopedStorageKey("alo-local:private-engagement", "b", "other-backend") +
      ":marketplace-extras";
    assert.equal(
      importLocalData({ entries: { [foreign]: { watchlist: ["chess"], openCounts: {} } } }, storage)
        .skipped,
      1,
    );
    setAloOwner(null);
    assert.deepEqual(exportLocalData(storage).entries, {});
    assert.equal(
      writeEngagement("marketplace-extras", null, { watchlist: [], openCounts: {} }, storage),
      false,
    );
    assert.deepEqual(readEngagement("marketplace-extras", null, storage), {
      watchlist: [],
      openCounts: {},
    });
    assert.equal(storage.getItem("alo-local:marketplace-extras"), old);
    setAloOwner("a");
    assert.deepEqual(exportLocalData(storage).entries, backup.entries);
  } finally {
    setAloOwner(null);
  }
});
test("malformed history, prototype keys, legacy imports and counters are bounded", () => {
  const storage = memory();
  try {
    setAloOwner("a");
    const mp = engagementKey("marketplace-extras", "a");
    const gm = engagementKey("game-extras", "a");
    assert.equal(
      importLocalData(
        {
          entries: {
            [mp]: { watchlist: ["x", "x"], openCounts: {} },
            [gm]: { lastPlayed: { chess: "invalid" }, sessionCounts: {} },
            "alo-local:game-extras": { lastPlayed: {}, sessionCounts: {} },
          },
        },
        storage,
      ).skipped,
      3,
    );
    const poison = JSON.parse(
      '{"watchlist":["__proto__","ok"],"openCounts":{"__proto__":8,"ok":123456789}}',
    );
    assert.deepEqual(normalizeMarketplaceExtras(poison), {
      watchlist: ["ok"],
      openCounts: { ok: 1_000_000 },
    });
    assert.deepEqual(countAppOpen({ watchlist: [], openCounts: { ok: 1_000_000 } }, "ok"), {
      watchlist: [],
      openCounts: { ok: 1_000_000 },
    });
    assert.equal(typeof toggleWatchlist({ watchlist: [], openCounts: {} }, "__proto__"), "string");
    assert.deepEqual(
      normalizeGameExtras({ lastPlayed: { chess: "invalid" }, sessionCounts: { chess: -1 } }),
      { lastPlayed: {}, sessionCounts: {} },
    );
    storage.setItem(mp, "broken JSON");
    assert.deepEqual(exportLocalData(storage).entries, {});
    assert.equal(
      writeEngagement(
        "marketplace-extras",
        "a",
        { watchlist: [], openCounts: {} },
        {
          ...storage,
          setItem() {
            throw Error("quota");
          },
        },
      ),
      false,
    );
  } finally {
    setAloOwner(null);
  }
});
