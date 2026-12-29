export const dayModes = {
  auto: { label: "Automatisch", ids: [] },
  morning: { label: "Morgen", ids: ["alarm", "dashboard", "health", "tools"] },
  evening: { label: "Abend", ids: ["dashboard", "health", "alarm", "postfach"] },
  training: {
    label: "Training",
    ids: ["training", "exercises", "programs", "run", "calisthenics"],
  },
  off: { label: "Aus", ids: [] },
} as const;
export type DayMode = keyof typeof dayModes;
export function dayView(mode: DayMode, hour: number) {
  const period = hour < 5 || hour >= 18 ? "evening" : hour < 12 ? "morning" : null;
  const selected = mode === "auto" ? period : mode;
  return {
    greeting:
      mode === "off"
        ? ""
        : period === "morning"
          ? "Guten Morgen"
          : period === "evening"
            ? "Guten Abend"
            : "Guten Tag",
    ids: selected ? dayModes[selected].ids : [],
  };
}
export function recentApps(raw: string | null, id?: string) {
  let data: unknown;
  try {
    data = JSON.parse(raw ?? "[]");
  } catch {
    return id ? [id] : [];
  }
  return [
    ...new Set(
      [id, ...(Array.isArray(data) ? data : [])].filter(
        (x): x is string => typeof x === "string" && x.length > 0 && x.length < 80,
      ),
    ),
  ].slice(0, 5);
}
export function visibleShortcuts<T extends { id: string }>(
  apps: readonly T[],
  ids: readonly string[],
) {
  return ids.flatMap((id) => apps.filter((app) => app.id === id));
}
export const shelves = { all: "Alle Spiele", favorites: "Favoriten", recent: "Zuletzt gespielt" };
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
