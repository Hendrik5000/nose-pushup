/**
 * Lieblingsteams für die Fußball-Seite — bewusst REIN LOKAL (localStorage).
 * Kein Cloud-Sync, kein Server-Claim: Die Favoriten leben nur auf diesem Gerät.
 * Identität sind die OpenLigaDB-Teamnamen (der Datensatz liefert keine stabile
 * teamId an dieser Stelle in der UI) — ändert ein Verein seinen Namen, muss der
 * Favorit neu gesetzt werden. Ehrlich dokumentiert, kein versteckter Anspruch.
 */

export const FOOTBALL_FAVORITES_STORAGE_KEY = "alo-football-favorites";
export const FOOTBALL_FAVORITES_LIMIT = 20;

export function parseFootballFavorites(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  for (const entry of value) {
    if (typeof entry !== "string") continue;
    const name = entry.trim().slice(0, 80);
    if (!name) continue;
    seen.add(name);
    if (seen.size >= FOOTBALL_FAVORITES_LIMIT) break;
  }
  return [...seen];
}

export function readFootballFavorites(
  storage: Pick<Storage, "getItem"> | null | undefined,
): string[] {
  if (!storage || typeof storage.getItem !== "function") return [];
  try {
    const raw = storage.getItem(FOOTBALL_FAVORITES_STORAGE_KEY);
    if (!raw) return [];
    return parseFootballFavorites(JSON.parse(raw));
  } catch {
    // Kaputtes JSON → ehrlich mit leerem Stand starten statt zu werfen.
    return [];
  }
}

export function writeFootballFavorites(
  storage: Pick<Storage, "setItem"> | null | undefined,
  teams: string[],
): void {
  if (!storage || typeof storage.setItem !== "function") return;
  try {
    storage.setItem(FOOTBALL_FAVORITES_STORAGE_KEY, JSON.stringify(parseFootballFavorites(teams)));
  } catch {
    // Speichern kann scheitern (privater Modus, Quota) — bewusst still, ohne Fake-Erfolg.
  }
}

/** Fügt ein Team hinzu oder entfernt es; Kappungsgrenze greift nur beim Hinzufügen. */
export function toggleFootballFavorite(teams: string[], team: string): string[] {
  const name = typeof team === "string" ? team.trim().slice(0, 80) : "";
  if (!name) return parseFootballFavorites(teams);
  const without = teams.filter((entry) => entry !== name);
  if (without.length !== teams.length) return without;
  return parseFootballFavorites([name, ...teams]);
}

export function isFavoriteTeam(teams: string[], team: string): boolean {
  return teams.includes(team);
}
