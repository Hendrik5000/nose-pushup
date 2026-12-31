import { matchesSettingsSearch } from "./profile-settings";

export const APP_SETTINGS_ENTRIES = [
  {
    id: "mira",
    title: "Mira",
    description: "KI-Anbieter, Spracheingabe und Datenfreigaben.",
  },
  {
    id: "health",
    title: "Alo Health",
    description: "Health Connect und Smartwatch-Verbindungen.",
  },
  {
    id: "alarm",
    title: "Wecker",
    description: "Weckzeit, Weckton und Aktivierung.",
  },
] as const;

export type AppSettingsEntryId = (typeof APP_SETTINGS_ENTRIES)[number]["id"];
export type FullScreenAppSettingsId = "mira" | "health";
export type AppSettingsReturnTarget =
  "/settings/apps" | "/ai" | "/mira-agent" | "/alo-code" | "/health";

export function isFullScreenAppSettingsId(value: unknown): value is FullScreenAppSettingsId {
  return value === "mira" || value === "health";
}

export function getAppSettingsEntry(value: unknown) {
  return APP_SETTINGS_ENTRIES.find((entry) => entry.id === value) ?? null;
}

export function resolveAppSettingsReturnTarget(
  appId: FullScreenAppSettingsId,
  value: unknown,
): AppSettingsReturnTarget {
  if (appId === "mira" && (value === "/ai" || value === "/mira-agent" || value === "/alo-code"))
    return value;
  if (appId === "health" && value === "/health") return "/health";
  return "/settings/apps";
}

export type SearchableAppSettingsId = AppSettingsEntryId | "games";

const APP_SEARCH_KEYWORDS = {
  mira: "Gemini Google OpenRouter KI API Schlüssel API-Schlüssel API-Key Modell Stimme Sprache Live Datenfreigaben",
  health: "Health Connect Smartwatch Uhr Schritte Aktivität Gesundheit",
  alarm: "Wecker Alarm Weckzeit Weckton Klingelton",
  games: "Spiele Spieleinstellungen Grafik Steuerung Darstellung Bedienung Ton",
} satisfies Record<SearchableAppSettingsId, string>;

/** Static, public labels only; never searches provider keys, selected accounts or personal data. */
export function filterAppSettingsSearch(query: string): SearchableAppSettingsId[] {
  return (Object.keys(APP_SEARCH_KEYWORDS) as SearchableAppSettingsId[]).filter((id) => {
    const entry = getAppSettingsEntry(id);
    return matchesSettingsSearch(
      `${entry?.title ?? "Spiele"} ${entry?.description ?? ""} ${APP_SEARCH_KEYWORDS[id]}`,
      query,
    );
  });
}
