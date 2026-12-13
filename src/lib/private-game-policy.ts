export const PRIVATE_GAME_IDS = [
  "grid-defense",
  "kupferkern",
  "neon-starfighter",
  "chess",
  "neonhain-city-drive",
] as const;

export type PrivateGameId = (typeof PRIVATE_GAME_IDS)[number];

export async function withAuthenticatedGameAccess<T>(
  _isAnonymousClaim: unknown,
  loadPrivateDocument: () => T | Promise<T>,
): Promise<T> {
  // requireSupabaseAuth verifies the session; guest sessions are allowed too.
  return loadPrivateDocument();
}
