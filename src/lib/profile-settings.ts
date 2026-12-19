export const PROFILE_SETTINGS_CATEGORIES = [
  {
    id: "profile",
    title: "Profil & Konto",
    subtitle: "Name, Foto, Konto und Fortschritt",
  },
  {
    id: "apps",
    title: "Apps",
    subtitle: "Mira, Alo Health und Wecker",
  },
  {
    id: "appearance",
    title: "Darstellung & Menüfarbe",
    subtitle: "Farbwelt, Stil, Navigation und Menü-Akzent",
    keywords: ["Erscheinungsbild", "Dunkelmodus", "Hellmodus", "Dark Mode", "Light Mode"],
  },
  {
    id: "training",
    title: "Training & Coach",
    subtitle: "Smart Coach und Trainingsübersicht",
  },
  {
    id: "community",
    title: "Freunde & Community",
    subtitle: "Freunde, Badges und öffentliches Profil",
  },
  {
    id: "notifications",
    title: "Benachrichtigungen",
    subtitle: "Erinnerungen und Push-Einstellungen",
  },
  {
    id: "controls",
    title: "Bedienung",
    subtitle: "Sound und haptisches Feedback",
  },
  {
    id: "privacy",
    title: "Datenschutz & Freigaben",
    subtitle: "Aktivität und geräteübergreifende Datenschutzoptionen",
  },
  {
    id: "history",
    title: "Trainingsverlauf",
    subtitle: "Letzte Einheiten ansehen oder entfernen",
  },
  {
    id: "support",
    title: "Hilfe & Diagnose",
    subtitle: "Kurzanleitung, Tour und Fehlerberichte",
  },
  {
    id: "security",
    title: "Sicherheitszentrum",
    subtitle: "Konto, Freigaben, KI-Zugriffe, Protokoll und Datenexport",
  },
  {
    id: "alo-lokal",
    title: "Meine Alo-Daten",
    subtitle: "Backup, Barrierefreiheit und lokale Nutzungszähler",
  },
] as const;

export type ProfileSettingsCategoryId = (typeof PROFILE_SETTINGS_CATEGORIES)[number]["id"];

export const PROFILE_SETTINGS_GROUPS = [
  { title: "Konto & Apps", categories: ["profile", "apps"] },
  { title: "Alo gestalten", categories: ["appearance"] },
  {
    title: "Dein Alo-Alltag",
    categories: ["training", "community", "notifications", "controls", "privacy", "history"],
  },
  { title: "Sicherheit", categories: ["security"] },
  { title: "Unterstützung", categories: ["support", "alo-lokal"] },
] as const satisfies ReadonlyArray<{
  title: string;
  categories: readonly ProfileSettingsCategoryId[];
}>;

export function isProfileSettingsCategory(value: unknown): value is ProfileSettingsCategoryId {
  return (
    typeof value === "string" &&
    PROFILE_SETTINGS_CATEGORIES.some((category) => category.id === value)
  );
}

export function getProfileSettingsCategory(value: unknown) {
  return PROFILE_SETTINGS_CATEGORIES.find((category) => category.id === value) ?? null;
}

/** Filter existing settings categories by title, subtitle, and common search terms. */
export function filterProfileSettingsGroups(query: string) {
  const normalizedQuery = query.trim().toLocaleLowerCase("de-DE");
  const groups = PROFILE_SETTINGS_GROUPS.map((group) => ({
    title: group.title,
    categories: group.categories.filter((categoryId) => {
      const category = getProfileSettingsCategory(categoryId);
      return (
        !normalizedQuery ||
        (category !== null &&
          `${category.title} ${category.subtitle} ${"keywords" in category ? category.keywords.join(" ") : ""}`
            .toLocaleLowerCase("de-DE")
            .includes(normalizedQuery))
      );
    }),
  }));
  return groups.filter((group) => group.categories.length > 0);
}
