import type { PrivateGameId } from "@/lib/private-game-policy";

/**
 * Zentrale Liste der Alo-eigenen Spiele (Private Games) — eine Quelle der
 * Wahrheit für die /games-Route und das Spiele-Widget auf dem Home-Dashboard.
 * Jeder Eintrag muss in PRIVATE_GAME_IDS (private-game-policy.ts) registriert
 * sein; die /games-Route validiert genau diese IDs.
 */
export type AloGameEntry = Readonly<{
  game: PrivateGameId;
  title: string;
  description: string;
}>;

export const ALO_GAMES: readonly AloGameEntry[] = Object.freeze([
  { game: "grid-defense", title: "Grid Defense", description: "Tower Defense" },
  { game: "kupferkern", title: "Kupferkern", description: "Energiepfad-Puzzle" },
  { game: "neon-starfighter", title: "Neon Starfighter", description: "Arcade-Shooter" },
  { game: "chess", title: "Alo Schach", description: "Schach" },
  {
    game: "neonhain-city-drive",
    title: "Neonhain City Drive",
    description: "3D-Stadterkundung",
  },
] as const satisfies readonly AloGameEntry[]);
