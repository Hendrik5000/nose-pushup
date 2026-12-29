export const PROFILE_SETTINGS_CATEGORIES = [
  {
    id: "profile",
    title: "Profil & Konto",
    subtitle: "Name, Foto, Konto und Fortschritt",
    keywords: ["Anzeigename", "Avatar", "E-Mail", "Fortschritt sichern"],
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
    keywords: [
      "Erscheinungsbild",
      "Dunkelmodus",
      "Hellmodus",
      "Dark Mode",
      "Light Mode",
      "Schwarz",
      "Homebar",
      "Dock",
      "Designstil",
    ],
  },
  {
    id: "training",
    title: "Training & Coach",
    subtitle: "Smart Coach und Trainingsübersicht",
  },
  {
    id: "community",
    title: "Freunde & Community",
    subtitle: "Freunde, Trophäen und öffentliches Profil",
    keywords: ["Badges", "Erfolge", "Vitrine"],
  },
  {
    id: "notifications",
    title: "Benachrichtigungen",
    subtitle: "Erinnerungen und Push-Einstellungen",
    keywords: ["Push", "Mitteilungen", "Alo-Fernbedienung"],
  },
  {
    id: "controls",
    title: "Bedienung",
    subtitle: "Sound und haptisches Feedback",
    keywords: ["Vibration", "Haptik", "Ton", "Töne", "Feedback testen"],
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
    keywords: ["Sicherung", "Lokale Daten", "Nutzungszähler"],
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

function normalizeSettingsSearch(value: string, germanTransliteration = false) {
  const lower = value.toLocaleLowerCase("de-DE").replace(/ß/g, "ss");
  const expanded = germanTransliteration
    ? lower.replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue")
    : lower;
  return expanded.normalize("NFKD").replace(/\p{M}/gu, "");
}

/** Match every term against one existing category, regardless of word order. */
export function filterProfileSettingsGroups(query: string) {
  if (query.length > 200) return [];
  const terms = query.trim().split(/\s+/).filter(Boolean);
  const normalizedTerms = terms.map((term) => [
    normalizeSettingsSearch(term),
    normalizeSettingsSearch(term, true),
  ]);
  const groups = PROFILE_SETTINGS_GROUPS.map((group) => ({
    title: group.title,
    categories: group.categories.filter((categoryId) => {
      const category = getProfileSettingsCategory(categoryId);
      if (!category) return false;
      const text = `${category.title} ${category.subtitle} ${"keywords" in category ? category.keywords.join(" ") : ""}`;
      const variants = [normalizeSettingsSearch(text), normalizeSettingsSearch(text, true)];
      return normalizedTerms.every((termVariants) =>
        termVariants.some((term) => variants.some((variant) => variant.includes(term))),
      );
    }),
  }));
  return groups.filter((group) => group.categories.length > 0);
}
