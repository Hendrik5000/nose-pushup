import { scopedStorageKey } from "../integrations/supabase/backendScope";
import { PRIVATE_GAME_IDS, type PrivateGameId } from "./private-game-policy";

export type GameMenuSettingsId = PrivateGameId | "darts";
export const NEONHAIN_QUALITY_OPTIONS = ["auto", "0.6", "0.85", "1.25"] as const;
export const NEONHAIN_STEERING_OPTIONS = ["precise", "balanced", "direct"] as const;
export type NeonhainQuality = (typeof NEONHAIN_QUALITY_OPTIONS)[number];
export type NeonhainSteering = (typeof NEONHAIN_STEERING_OPTIONS)[number];
export type GameMenuPreferences = {
  showHints: boolean;
  reduceMenuMotion: boolean;
  neonhainQuality?: NeonhainQuality;
  neonhainSteering?: NeonhainSteering;
};
export function isNeonhainQuality(value: unknown): value is NeonhainQuality {
  return NEONHAIN_QUALITY_OPTIONS.some((option) => option === value);
}
export function isNeonhainSteering(value: unknown): value is NeonhainSteering {
  return NEONHAIN_STEERING_OPTIONS.some((option) => option === value);
}
export type GamePreferencesStorage = Pick<Storage, "getItem" | "setItem">;

export const DEFAULT_GAME_MENU_PREFERENCES: Readonly<GameMenuPreferences> = Object.freeze({
  showHints: true,
  reduceMenuMotion: false,
});

export function isGameMenuSettingsId(value: unknown): value is GameMenuSettingsId {
  return value === "darts" || PRIVATE_GAME_IDS.some((game) => game === value);
}

function localStorageOrNull(): GamePreferencesStorage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function gameMenuPreferencesKey(userId: string, game: GameMenuSettingsId) {
  return scopedStorageKey("alo-local:game-menu", userId) + ":" + game;
}

export function normalizeGameMenuPreferences(value: unknown): GameMenuPreferences {
  const item = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  return {
    showHints: typeof item.showHints === "boolean" ? item.showHints : true,
    reduceMenuMotion: item.reduceMenuMotion === true,
    ...(isNeonhainQuality(item.neonhainQuality) ? { neonhainQuality: item.neonhainQuality } : {}),
    ...(isNeonhainSteering(item.neonhainSteering)
      ? { neonhainSteering: item.neonhainSteering }
      : {}),
  };
}

export function readGameMenuPreferences(
  userId: string | null,
  game: GameMenuSettingsId,
  storage = localStorageOrNull(),
): GameMenuPreferences {
  if (!userId || !storage || !isGameMenuSettingsId(game))
    return { ...DEFAULT_GAME_MENU_PREFERENCES };
  try {
    return normalizeGameMenuPreferences(
      JSON.parse(storage.getItem(gameMenuPreferencesKey(userId, game)) ?? "null"),
    );
  } catch {
    return { ...DEFAULT_GAME_MENU_PREFERENCES };
  }
}

export function writeGameMenuPreferences(
  userId: string | null,
  game: GameMenuSettingsId,
  value: GameMenuPreferences,
  storage = localStorageOrNull(),
): boolean {
  if (!userId || !storage || !isGameMenuSettingsId(game)) return false;
  if (typeof value.showHints !== "boolean" || typeof value.reduceMenuMotion !== "boolean")
    return false;
  if (value.neonhainQuality !== undefined && !isNeonhainQuality(value.neonhainQuality))
    return false;
  if (value.neonhainSteering !== undefined && !isNeonhainSteering(value.neonhainSteering))
    return false;
  try {
    storage.setItem(
      gameMenuPreferencesKey(userId, game),
      JSON.stringify(normalizeGameMenuPreferences(value)),
    );
    return true;
  } catch {
    return false;
  }
}
