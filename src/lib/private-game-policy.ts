export const PRIVATE_GAME_IDS = [
  "grid-defense",
  "kupferkern",
  "neon-starfighter",
  "chess",
  "neonhain-city-drive",
] as const;

export type PrivateGameId = (typeof PRIVATE_GAME_IDS)[number];

/**
 * Address of the games page. An unknown game counts as none; it must be named as undefined,
 * because the router otherwise keeps the unchecked value. The route tree is part of every
 * start of Alo, so this check does without a schema library.
 */
export function parseGamesSearch(search: Record<string, unknown>): {
  game?: PrivateGameId | undefined;
} {
  return { game: PRIVATE_GAME_IDS.find((id) => id === search["game"]) };
}

export async function withAuthenticatedGameAccess<T>(
  _isAnonymousClaim: unknown,
  loadPrivateDocument: () => T | Promise<T>,
): Promise<T> {
  // requireSupabaseAuth verifies the session; guest sessions are allowed too.
  return loadPrivateDocument();
}
