import { ALO_GAMES } from "./games-catalog";
import type { MarketplacePluginManifest } from "./marketplace";

const TAGLINES: Readonly<Record<string, string>> = {
  "alo-mira": "Fragen, planen und eigene Apps bauen",
  "alo-nexus-chat": "Chats, Gruppen und Sprachnachrichten",
  "alo-health-app": "Gesundheitswerte und Schlaf im Blick",
  "alo-settings": "Profil, Aussehen und Konto",
  "alo-training": "Heutiges Training, Pläne und Fortschritt",
  "alo-admin": "Rollen und Verwaltung",
  "alo-all-areas": "Alle weiteren Alo-Bereiche",
  "alo-workspace-tools": "Alle Alo-Werkzeuge",
  "alo-marketplace": "Apps und Spiele entdecken",
  "alo-smart-coach": "Fragen zu Training und Übungen",
  "alo-news": "Neuigkeiten, Updates und Recherche mit Mira",
  "alo-postfach": "Einladungen und verpasste Anrufe",
  "alo-sports": "Fußball, Tabellen und Lieblingsteams",
  "alo-today": "Aufgaben und Gespeichertes für heute",
  "alo-quick-search": "Alles in Alo durchsuchen",
  "alo-quick-save": "Notizen, Links und Anhänge ablegen",
  "alo-collections": "Gespeichertes ordnen",
  "alo-shortcuts": "Häufige Aktionen direkt starten",
  "alo-privacy": "Datenfreigaben verwalten",
  "alo-football": "Früherer Einstieg in Alo Sports",
};

/** One short line for lists: what the app is for. The details view shows the full description. */
export function marketplaceTagline(plugin: MarketplacePluginManifest): string {
  const { action } = plugin;
  if (action.type === "open-game") {
    const game = ALO_GAMES.find((entry) => entry.game === action.gameId);
    if (game) return game.description;
  }
  return Object.hasOwn(TAGLINES, plugin.id) ? TAGLINES[plugin.id] : plugin.description;
}
