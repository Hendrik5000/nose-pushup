import type { PrivateGameId } from "@/lib/private-game-policy";

export const GAME_INPUT_OPTIONS = [
  { id: "all", label: "Alle" },
  { id: "touch", label: "Touch" },
  { id: "keyboard", label: "Tastatur" },
  { id: "controller", label: "Controller" },
] as const;

export type GameInputFilter = (typeof GAME_INPUT_OPTIONS)[number]["id"];
export type GameInput = Exclude<GameInputFilter, "all">;

/**
 * Zentrale Liste der Alo-eigenen Spiele. Eingabearten und Regeln beschreiben
 * nur vorhandene, im Spiel implementierte Bedienmöglichkeiten.
 */
export type AloGameEntry = Readonly<{
  game: PrivateGameId;
  title: string;
  description: string;
  inputs: readonly GameInput[];
  instructions: string;
  modes: string;
}>;

export const ALO_GAMES: readonly AloGameEntry[] = Object.freeze([
  {
    game: "grid-defense",
    title: "Grid Defense",
    description: "Tower Defense",
    inputs: ["touch"],
    instructions:
      "Wähle einen Turm, tippe oder klicke auf ein freies Feld und starte die nächste Welle.",
    modes: "Solo · Gegnerwellen und Verteidigung des Kerns.",
  },
  {
    game: "kupferkern",
    title: "Kupferkern",
    description: "Energiepfad-Puzzle",
    inputs: ["touch", "keyboard"],
    instructions:
      "Drehe Leitungen per Klick, Touch oder Tastatur (Tab und Enter), bis jeder Kern Strom hat.",
    modes: "Solo · 60 Rätsel in fünf Kapiteln mit Sternen.",
  },
  {
    game: "neon-starfighter",
    title: "Neon Starfighter",
    description: "Arcade-Shooter",
    inputs: ["touch", "keyboard"],
    instructions:
      "Wähle eine Schiffsklasse. Bewege mit Pfeiltasten oder WASD, feuere mit Leertaste; mobil per Ziehen.",
    modes: "Solo · Missionen, Schiffsklassen und Hangar.",
  },
  {
    game: "chess",
    title: "Alo Schach",
    description: "Schach",
    inputs: ["touch", "keyboard"],
    instructions:
      "Wähle eine Figur und ein erlaubtes Zielfeld. Mit Pfeiltasten navigieren, mit Enter auswählen.",
    modes: "Zwei Spieler am selben Gerät oder gegen den lokalen Mira-Bot.",
  },
  {
    game: "neonhain-city-drive",
    title: "Neonhain Vector",
    description: "3D-Stadt · Fahren, Fliegen, Schwingen",
    inputs: ["touch", "keyboard", "controller"],
    instructions:
      "Fahre mit Touch, WASD/Pfeiltasten oder einem kompatiblen Controller. Im Stand wechselst du mit V in den Fluganzug: E halten schwingt am Magnetseil, U und J ändern die Höhe, die Leertaste feuert.",
    modes:
      "Stadterkundung, Fahrzeuge und Missionen. Im Einsatz „Nachtstrom“ verfolgst du ein Störsignal bis in die Skyline; im Freiflug warten Alarme und Rettungen.",
  },
] as const satisfies readonly AloGameEntry[]);

export function filterGamesByInput(
  entries: readonly AloGameEntry[],
  input: GameInputFilter,
): AloGameEntry[] {
  return entries.filter((entry) => input === "all" || entry.inputs.includes(input));
}

export function gameInputLabel(input: GameInput): string {
  return GAME_INPUT_OPTIONS.find((option) => option.id === input)?.label ?? input;
}
