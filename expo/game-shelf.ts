export const GAME_INPUT_OPTIONS = [
  { id: "all", label: "Alle" },
  { id: "touch", label: "Touch" },
  { id: "keyboard", label: "Tastatur" },
  { id: "controller", label: "Controller" },
] as const;

export type GameInputFilter = (typeof GAME_INPUT_OPTIONS)[number]["id"];
export type GameInput = Exclude<GameInputFilter, "all">;


export type AloGameEntry = Readonly<{
  game: string;
  title: string;
  description: string;
  inputs: readonly GameInput[];
  instructions: string;
  modes: string;
}>;


export function filterGamesByInput(
  entries: readonly AloGameEntry[],
  input: GameInputFilter,
): AloGameEntry[] {
  return entries.filter((entry) => input === "all" || entry.inputs.includes(input));
}

export function gameInputLabel(input: GameInput): string {
  return GAME_INPUT_OPTIONS.find((option) => option.id === input)?.label ?? input;
}

export const shelves = { all: "Alle", favorites: "Favoriten", recent: "Zuletzt" };
export function gameShelf<T extends { game: string }>(
  games: readonly T[],
  store: { favorites?: readonly string[]; lastPlayed: Record<string, string> },
  shelf: keyof typeof shelves,
  now = Date.now(),
) {
  const played = (item: T) => Date.parse(store.lastPlayed[item.game]);
  const favorite = (item: T) => Number(store.favorites?.includes(item.game) ?? false);
  if (shelf === "recent")
    return games
      .filter((item) => played(item) <= now && played(item) >= 0)
      .sort((a, b) => played(b) - played(a));
  if (shelf === "favorites") return games.filter(favorite);
  return [...games].sort((a, b) => favorite(b) - favorite(a));
}
