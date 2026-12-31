import {
  DEFAULT_GAME_MENU_PREFERENCES,
  gameMenuPreferencesKey,
  isGameMenuSettingsId,
  isNeonhainQuality,
  isNeonhainSteering,
  type GameMenuPreferences,
  type GameMenuSettingsId,
  type GamePreferencesStorage,
} from "./game-menu-preferences";
import { PRIVATE_GAME_IDS } from "./private-game-policy";

/** Individual cloud revisions mean an edit to chess never conflicts with darts. */
export type GameControlPreferenceKey = `game-controls:${GameMenuSettingsId}`;
export const GAME_CONTROL_KEYS = [...PRIVATE_GAME_IDS, "darts"].map(
  (game) => `game-controls:${game}` as GameControlPreferenceKey,
);
export type GameAccountControls = Pick<GameMenuPreferences, "showHints" | "reduceMenuMotion">;
export function gameControlKey(game: GameMenuSettingsId): GameControlPreferenceKey {
  return `game-controls:${game}`;
}
export function gameForControlKey(key: unknown): GameMenuSettingsId | null {
  if (typeof key !== "string" || !key.startsWith("game-controls:")) return null;
  const game = key.slice("game-controls:".length);
  return isGameMenuSettingsId(game) ? game : null;
}
export function isGameControlKey(key: unknown): key is GameControlPreferenceKey {
  return gameForControlKey(key) !== null;
}
const isObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
export function validGameAccountControls(value: unknown): value is GameAccountControls {
  return (
    isObject(value) &&
    Object.keys(value).length === 2 &&
    Object.hasOwn(value, "showHints") &&
    Object.hasOwn(value, "reduceMenuMotion") &&
    typeof value.showHints === "boolean" &&
    typeof value.reduceMenuMotion === "boolean"
  );
}
export function projectGameAccountControls(value: GameMenuPreferences): GameAccountControls {
  return { showHints: value.showHints, reduceMenuMotion: value.reduceMenuMotion };
}
export function isDefaultGameControls(value: GameAccountControls) {
  return (
    value.showHints === DEFAULT_GAME_MENU_PREFERENCES.showHints &&
    value.reduceMenuMotion === DEFAULT_GAME_MENU_PREFERENCES.reduceMenuMotion
  );
}

/** Preserve existing, valid device-specific fields. Corruption is not an absent preference. */
function readExact(
  owner: string,
  game: GameMenuSettingsId,
  storage: Pick<Storage, "getItem">,
): GameMenuPreferences | null {
  if (!owner || !isGameMenuSettingsId(game)) throw Error("Ungültiges Spielkonto.");
  const raw = storage.getItem(gameMenuPreferencesKey(owner, game));
  if (raw === null) return null;
  const value: unknown = JSON.parse(raw);
  if (
    !isObject(value) ||
    !Object.keys(value).every((key) =>
      ["showHints", "reduceMenuMotion", "neonhainQuality", "neonhainSteering"].includes(key),
    ) ||
    typeof value.showHints !== "boolean" ||
    typeof value.reduceMenuMotion !== "boolean" ||
    (Object.hasOwn(value, "neonhainQuality") && !isNeonhainQuality(value.neonhainQuality)) ||
    (Object.hasOwn(value, "neonhainSteering") && !isNeonhainSteering(value.neonhainSteering))
  )
    throw Error("Spieleinstellung nicht lesbar.");
  return {
    showHints: value.showHints,
    reduceMenuMotion: value.reduceMenuMotion,
    ...(isNeonhainQuality(value.neonhainQuality) ? { neonhainQuality: value.neonhainQuality } : {}),
    ...(isNeonhainSteering(value.neonhainSteering)
      ? { neonhainSteering: value.neonhainSteering }
      : {}),
  };
}
export function readGameAccountControls(
  owner: string,
  game: GameMenuSettingsId,
  storage: Pick<Storage, "getItem">,
) {
  const value = readExact(owner, game, storage);
  return value ? projectGameAccountControls(value) : null;
}
export function applyGameAccountControls(
  owner: string,
  game: GameMenuSettingsId,
  value: GameAccountControls,
  storage: GamePreferencesStorage,
) {
  if (!validGameAccountControls(value)) throw Error("Ungültige Spieleinstellung.");
  const local = readExact(owner, game, storage) ?? DEFAULT_GAME_MENU_PREFERENCES;
  storage.setItem(gameMenuPreferencesKey(owner, game), JSON.stringify({ ...local, ...value }));
}
