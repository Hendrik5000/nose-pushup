const sections = [
  {
    id: "communication",
    label: "KI & Kommunikation",
    apps: ["mira", "nexus", "news", "postfach", "mira-devices", "mira-agent", "alo-code"],
  },
  {
    id: "sports",
    label: "Training & Gesundheit",
    apps: ["training", "health", "exercises", "programs", "run", "calisthenics", "coach"],
  },
  {
    id: "compete",
    label: "Wettkampf & Sport",
    apps: ["battle", "battle-league", "leaderboard", "season", "clubs", "sport"],
  },
  { id: "games", label: "Spiele", apps: ["games", "neonhain-city-drive", "gta6", "darts"] },
  {
    id: "tools",
    label: "Alltag & Einstellungen",
    apps: ["dashboard", "tools", "alarm", "browser", "marketplace", "settings"],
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

/** How far an app's colour lies from the chosen one; `null` for administration, which has none. */
export function aloAppTurn(id: string): number | null {
  if (id.startsWith("admin") || id === "darts") return null;
  const section = aloAppSection(id);
  if (id === "news") return 72;
  // Preserve the established colours of every existing app.
  const place = Math.max(
    0,
    (section.apps as readonly string[]).filter((app) => app !== "news").indexOf(id),
  );
  return TURNS[section.id] + place * 9;
}
const TURNS: Record<AloAppSectionId, number> = {
  communication: 0,
  sports: 150,
  compete: 95,
  games: 55,
  tools: -75,
  other: 0,
};

/** Organize already visible apps; never add apps or grant access. */
export function groupAloApps<T extends { id: string }>(apps: readonly T[]) {
  return sections.flatMap((section) => {
    const order = section.apps as readonly string[];
    const entries = apps
      .filter((app) => aloAppSection(app.id).id === section.id)
      .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    return entries.length ? [{ id: section.id, label: section.label, apps: entries }] : [];
  });
}

/** Suggestions are drafts only. Existing custom folder names and app choices stay untouched. */
export function suggestAloDockFolders<T extends { id: string }>(
  apps: readonly T[],
  existing: readonly { label: string; apps: readonly string[] }[],
) {
  return groupAloApps(apps)
    .filter(({ id }) => id === "sports" || id === "compete" || id === "games")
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
