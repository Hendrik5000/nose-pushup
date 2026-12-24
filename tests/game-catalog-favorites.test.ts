import test from "node:test";
import assert from "node:assert/strict";
import {
  emptyGameExtras,
  isValidGameExtras,
  lastAvailableGame,
  normalizeGameExtras,
  startGameSession,
  toggleGameFavorite,
} from "../src/lib/extras-stores";
import { readEngagement, writeEngagement } from "../src/lib/private-engagement";

const available = ["chess", "grid-defense"] as const;
test("last game opens only the last successful available game, not a future stamp or retired game", () => {
  let store = emptyGameExtras();
  assert.equal(lastAvailableGame(store, available, 1000), null);
  store = startGameSession(store, "chess", new Date(100));
  store = startGameSession(store, "grid-defense", new Date(200));
  store = startGameSession(store, "retired", new Date(300));
  assert.equal(lastAvailableGame(store, available, 1000), "grid-defense");
  assert.equal(lastAvailableGame(store, available, 150), "chess");
});
test("favorites survive opens and reloads in the same account, older backups remain valid", () => {
  let store = toggleGameFavorite(emptyGameExtras(), "chess", available)!;
  store = toggleGameFavorite(store, "grid-defense", available)!;
  const opened = startGameSession(store, "chess", new Date(100));
  assert.deepEqual(opened.favorites, ["chess", "grid-defense"]);
  assert.deepEqual(normalizeGameExtras(opened).favorites, opened.favorites);
  assert.equal(isValidGameExtras(emptyGameExtras()), true);
  assert.equal(isValidGameExtras({ ...opened, favorites: ["chess", "chess"] }), false);
  assert.equal(isValidGameExtras({ ...opened, favorites: ["__proto__"] }), false);
  assert.equal(toggleGameFavorite(store, "unknown", ["chess", "grid-defense"]), null);
  assert.deepEqual(
    toggleGameFavorite({ ...store, favorites: ["retired"] }, "chess", available)?.favorites,
    ["retired", "chess"],
  );
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
  assert.equal(writeEngagement("game-extras", "a", opened, storage), true);
  assert.deepEqual(readEngagement("game-extras", "b", storage), emptyGameExtras());
  assert.deepEqual(readEngagement("game-extras", null, storage), emptyGameExtras());
  assert.deepEqual(readEngagement("game-extras", "a", storage).favorites, [
    "chess",
    "grid-defense",
  ]);
  assert.deepEqual(toggleGameFavorite(opened, "chess", available)?.favorites, ["grid-defense"]);
});
