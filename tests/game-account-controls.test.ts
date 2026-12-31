import test from "node:test";
import assert from "node:assert/strict";
import {
  GAME_CONTROL_KEYS,
  gameControlKey,
  gameForControlKey,
  isDefaultGameControls,
  readGameAccountControls,
  applyGameAccountControls,
  validGameAccountControls,
} from "../src/lib/game-account-controls";
import {
  gameMenuPreferencesKey,
  DEFAULT_GAME_MENU_PREFERENCES,
} from "../src/lib/game-menu-preferences";
import { PRIVATE_GAME_IDS } from "../src/lib/private-game-policy";

test("only each known game's two controls enter a cloud payload", () => {
  assert.deepEqual(
    GAME_CONTROL_KEYS,
    [...PRIVATE_GAME_IDS, "darts"].map((game) => `game-controls:${game}`),
  );
  assert.equal(gameForControlKey("game-controls:unknown"), null);
  assert.equal(gameForControlKey(gameControlKey("chess")), "chess");
  assert.equal(validGameAccountControls(DEFAULT_GAME_MENU_PREFERENCES), true);
  assert.equal(isDefaultGameControls(DEFAULT_GAME_MENU_PREFERENCES), true);
  for (const bad of [
    { showHints: true },
    { showHints: "true", reduceMenuMotion: false },
    { showHints: true, reduceMenuMotion: false, neonhainQuality: "auto" },
    { showHints: true, reduceMenuMotion: false, token: "dummy" },
  ])
    assert.equal(validGameAccountControls(bad), false);
});
test("restoring cloud controls preserves device graphics and steering and other accounts/games", () => {
  const data = new Map<string, string>();
  const store = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
  };
  const a = gameMenuPreferencesKey("a", "neonhain-city-drive"),
    b = gameMenuPreferencesKey("b", "neonhain-city-drive"),
    c = gameMenuPreferencesKey("a", "chess");
  data.set(
    a,
    JSON.stringify({
      showHints: true,
      reduceMenuMotion: false,
      neonhainQuality: "0.6",
      neonhainSteering: "direct",
    }),
  );
  data.set(b, JSON.stringify({ showHints: false, reduceMenuMotion: false }));
  data.set(c, JSON.stringify({ showHints: true, reduceMenuMotion: true }));
  assert.deepEqual(readGameAccountControls("a", "neonhain-city-drive", store), {
    showHints: true,
    reduceMenuMotion: false,
  });
  applyGameAccountControls(
    "a",
    "neonhain-city-drive",
    { showHints: false, reduceMenuMotion: true },
    store,
  );
  assert.deepEqual(JSON.parse(data.get(a)!), {
    showHints: false,
    reduceMenuMotion: true,
    neonhainQuality: "0.6",
    neonhainSteering: "direct",
  });
  assert.deepEqual(readGameAccountControls("b", "neonhain-city-drive", store), {
    showHints: false,
    reduceMenuMotion: false,
  });
  assert.deepEqual(readGameAccountControls("a", "chess", store), {
    showHints: true,
    reduceMenuMotion: true,
  });
  assert.equal(readGameAccountControls("unknown", "chess", store), null);
  data.set(c, "{");
  assert.throws(() =>
    applyGameAccountControls("a", "chess", { showHints: false, reduceMenuMotion: true }, store),
  );
  assert.equal(data.get(c), "{");
});
