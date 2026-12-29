const sections = [
  {
    id: "communication",
    label: "KI & Kommunikation",
    apps: ["mira", "nexus", "postfach", "mira-devices", "alo-code"],
  },
  {
    id: "sports",
    label: "Sport & Gesundheit",
    apps: [
      "sport",
      "training",
      "exercises",
      "health",
      "programs",
      "coach",
      "calisthenics",
      "run",
      "season",
      "battle",
      "battle-league",
      "leaderboard",
      "clubs",
    ],
  },
  { id: "games", label: "Spiele", apps: ["games", "neonhain-city-drive", "gta6", "darts"] },
  {
    id: "tools",
    label: "Alltag & Einstellungen",
    apps: ["dashboard", "browser", "tools", "alarm", "marketplace", "settings"],
  },
  { id: "other", label: "Weitere Apps", apps: [] },
] as const;

export type AloAppSectionId = (typeof sections)[number]["id"];

export function aloAppSection(id: string) {
  return (
    sections.find((section) => (section.apps as readonly string[]).includes(id)) ??
    sections[sections.length - 1]
  );
}

/** Keep admin-only apps out of the library until the server role check grants access. */
export function filterAloAppsForAccess<T extends { id: string; adminOnly?: boolean }>(
  apps: readonly T[],
  canSeeAdmin: boolean,
) {
  return apps.filter((app) => !app.adminOnly || canSeeAdmin);
}

/** Organize already visible apps; never add apps or grant access. */
export function groupAloApps<T extends { id: string }>(apps: readonly T[]) {
  return sections.flatMap((section) => {
    const entries = apps.filter((app) => aloAppSection(app.id).id === section.id);
    return entries.length ? [{ id: section.id, label: section.label, apps: entries }] : [];
  });
}

/** Suggestions are drafts only. Existing custom folder names and app choices stay untouched. */
export function suggestAloDockFolders<T extends { id: string }>(
  apps: readonly T[],
  existing: readonly { label: string; apps: readonly string[] }[],
) {
  return groupAloApps(apps)
    .filter((section) => section.id === "sports" || section.id === "games")
    .filter(
      (section) =>
        !existing.some(
          (folder) =>
            folder.label.trim().toLocaleLowerCase("de") === section.label.toLocaleLowerCase("de") ||
            (folder.apps.length === section.apps.length &&
              section.apps.every((app) => folder.apps.includes(app.id))),
        ),
    )
    .map((section) => ({ label: section.label, apps: section.apps.map((app) => app.id) }));
}
