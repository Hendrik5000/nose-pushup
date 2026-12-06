export type HomeAppLauncherMode = "all" | "favorites" | "recent";

export type HomeAppLauncherTile = Readonly<{
  id: string;
  title: string;
  groupId: string;
}>;

export type HomeAppLauncherGroup<T extends HomeAppLauncherTile> = Readonly<{
  id: string;
  label: string;
  tiles: readonly T[];
}>;

export type HomeAppLauncherGroupDefinition = Readonly<{
  id: string;
  label: string;
}>;

export function filterHomeAppLauncher<T extends HomeAppLauncherTile>(
  tiles: readonly T[],
  options: Readonly<{
    mode: HomeAppLauncherMode;
    categoryId: string | "all";
    query: string;
    favoriteIds: readonly string[];
    recentIds: readonly string[];
    groups: readonly HomeAppLauncherGroupDefinition[];
  }>,
): readonly HomeAppLauncherGroup<T>[] {
  const query = options.query.trim().normalize("NFC").toLocaleLowerCase("de-DE");
  let candidates = tiles.filter((tile) => {
    if (options.mode === "favorites" && !options.favoriteIds.includes(tile.id)) return false;
    if (options.mode === "recent" && !options.recentIds.includes(tile.id)) return false;
    if (options.categoryId !== "all" && tile.groupId !== options.categoryId) return false;
    return !query || tile.title.normalize("NFC").toLocaleLowerCase("de-DE").includes(query);
  });

  if (options.mode === "recent") {
    const recentRank = new Map(options.recentIds.map((id, index) => [id, index]));
    candidates = [...candidates].sort(
      (left, right) =>
        (recentRank.get(left.id) ?? Number.MAX_SAFE_INTEGER) -
        (recentRank.get(right.id) ?? Number.MAX_SAFE_INTEGER),
    );
  }

  if (options.mode !== "all") {
    if (candidates.length === 0) return [];
    const label = options.mode === "favorites" ? "Favoriten" : "Zuletzt geöffnet";
    return [{ id: options.mode, label, tiles: candidates }];
  }

  if (options.categoryId === "all") {
    return candidates.length > 0
      ? [{ id: "launcher-all", label: "Alle Apps", tiles: candidates }]
      : [];
  }

  const group = options.groups.find(({ id }) => id === options.categoryId);
  return group && candidates.length > 0
    ? [{ ...group, tiles: candidates.filter((tile) => tile.groupId === group.id) }].filter(
        ({ tiles }) => tiles.length > 0,
      )
    : [];
}
