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
