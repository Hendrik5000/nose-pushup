import { ACCOUNT_PREFERENCE_KEYS, type PreferenceKey } from "./account-preferences";

type CloudStatus = "local" | "pending" | "synced" | "conflict";

/** The exact synced groups, not a claim about all of Alo's data or any API secrets. */
export const ACCOUNT_PREFERENCE_LABELS: Record<PreferenceKey, string> = {
  "profile-look": "Profilbanner und Rahmen",
  "mira-model": "Mira-Modell",
  "mira-gemini-mode": "Gemini-Modell",
  "mira-reply": "Mira-Antwortstil",
  "mira-mascot": "Mira-Begleiter",
  "mira-tempo": "Mira-Sprechtempo",
  "marketplace-interests": "Marketplace-Interessen",
  "life-look": "Life-RPG-Darstellung",
  "space-schedule": "Alo Spaces",
  "dashboard-layout": "Übersicht und Widgets",
  "dock-layout": "Dock und Ordner",
  "game-favorites": "Spielfavoriten",
  "theme-favorites": "Farbwelt-Favoriten",
  "weight-unit": "Gewichtseinheit",
  "alo-code-repository": "Alo Code Repository",
  "game-controls:grid-defense": "Grid Defense · Hinweise & Menübewegung",
  "game-controls:kupferkern": "Kupferkern · Hinweise & Menübewegung",
  "game-controls:neon-starfighter": "Neon Starfighter · Hinweise & Menübewegung",
  "game-controls:chess": "Schach · Hinweise & Menübewegung",
  "game-controls:neonhain-city-drive": "Neonhain · Hinweise & Menübewegung",
  "game-controls:darts": "Dart · Hinweise & Menübewegung",
};

export const ACCOUNT_PREFERENCE_STATUS_LABELS: Record<CloudStatus, string> = {
  synced: "Zuletzt bestätigt",
  pending: "Ausstehend",
  conflict: "Konflikt",
  local: "Nicht bestätigt",
};

/** Only statuses are read once per registered key. No preference values, keys, or network calls. */
export function summarizeAccountPreferenceStatus(read: (key: PreferenceKey) => CloudStatus) {
  const counts: Record<CloudStatus, number> = { synced: 0, pending: 0, conflict: 0, local: 0 };
  const rows = ACCOUNT_PREFERENCE_KEYS.map((key) => {
    const status = read(key);
    counts[status] += 1;
    return { key, label: ACCOUNT_PREFERENCE_LABELS[key], status };
  });
  return { counts, rows };
}
