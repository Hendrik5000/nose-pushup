import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  gameMenuPreferencesKey,
  isGameMenuSettingsId,
  normalizeGameMenuPreferences,
  readGameMenuPreferences,
  writeGameMenuPreferences,
} from "../src/lib/game-menu-preferences";

const memoryStorage = () => {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
};

test("game menu preferences are local, isolated by account and game, and default on first use", () => {
  const storage = memoryStorage();
  const defaults = { showHints: true, reduceMenuMotion: false };
  const changed = { showHints: false, reduceMenuMotion: true };
  assert.deepEqual(readGameMenuPreferences("a", "darts", storage), defaults);
  assert.equal(writeGameMenuPreferences("a", "darts", changed, storage), true);
  assert.deepEqual(readGameMenuPreferences("a", "darts", storage), changed);
  assert.deepEqual(readGameMenuPreferences("b", "darts", storage), defaults);
  assert.deepEqual(readGameMenuPreferences("a", "chess", storage), defaults);
  assert.notEqual(gameMenuPreferencesKey("a", "darts"), gameMenuPreferencesKey("a", "chess"));
  assert.equal(writeGameMenuPreferences(null, "darts", changed, storage), false);
});

test("bad or blocked storage cannot silently report a successful change", () => {
  const storage = memoryStorage();
  storage.setItem(gameMenuPreferencesKey("a", "darts"), "{bad");
  assert.deepEqual(readGameMenuPreferences("a", "darts", storage), {
    showHints: true,
    reduceMenuMotion: false,
  });
  assert.deepEqual(normalizeGameMenuPreferences({ showHints: "no", reduceMenuMotion: 1 }), {
    showHints: true,
    reduceMenuMotion: false,
  });
  assert.equal(isGameMenuSettingsId("not-a-game"), false);
  assert.equal(
    writeGameMenuPreferences(
      "a",
      "darts",
      { showHints: false, reduceMenuMotion: true },
      {
        getItem: () => null,
        setItem: () => {
          throw Error("blocked");
        },
      },
    ),
    false,
  );
});

test("Darts uses the same real controls in a paused match and its account-gated settings page", () => {
  const game = readFileSync("src/components/DartsMiniGame.tsx", "utf8");
  const page = readFileSync("src/components/settings/GameSettingsPage.tsx", "utf8");
  const route = readFileSync("src/routes/_authenticated/settings.apps.$appId.tsx", "utf8");
  const controls = readFileSync("src/components/settings/GameMenuPreferencesPanel.tsx", "utf8");
  assert.match(game, /gamePreferences\.value\.showHints && active && !paused/);
  assert.match(game, /<GameMenuPreferencesPanel game="darts" \{\.\.\.gamePreferences\}/);
  assert.match(page, /<GameMenuPreferencesPanel game=\{game\} \{\.\.\.preferences\}/);
  assert.match(game, /if \(pauseSettingsOpen\) closePauseSettings\(\)/);
  assert.match(route, /getAdminAreaAccess\(\)\.catch\(\(\) => false\)/);
  assert.match(route, /dartsSettingsAdminId === user\.id/);
  assert.match(route, /ALO_GAMES\.map\(/);
  assert.match(route, /game === "darts" && dartsAllowed/);
  assert.match(controls, /getAloOwnerEpoch\(\) !== epoch/);
  assert.match(controls, /status: saved \? "saved" : "failed"/);
});
