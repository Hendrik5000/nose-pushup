export type SportsResponseShape = "array" | "events" | "table" | "teams";

/** Distinguish a known empty collection from a network or malformed response. */
export function isSportsResponseValid(value: unknown, shape: SportsResponseShape): boolean {
  if (shape === "array") return Array.isArray(value);
  if (!value || typeof value !== "object" || !(shape in value)) return false;
  const collection = (value as Record<string, unknown>)[shape];
  return collection === null || Array.isArray(collection);
}

export type SportsRefreshStamp = { key: string; confirmedAt: number };
export function confirmedSportsRefresh(
  previous: Record<string, SportsRefreshStamp>,
  key: string,
  successful: boolean,
  now = Date.now(),
): Record<string, SportsRefreshStamp> {
  if (!successful) return previous;
  return { ...previous, [key]: { key, confirmedAt: now } };
}

export function sportsRefreshLabel(
  stamp: SportsRefreshStamp | undefined,
  current: boolean,
  loading: boolean,
): string {
  if (!stamp)
    return loading ? "Daten werden geladen" : "Noch keine vollständige Aktualisierung bestätigt";
  const time = new Intl.DateTimeFormat("de-DE", { dateStyle: "short", timeStyle: "short" }).format(
    stamp.confirmedAt,
  );
  return `Letzte vollständige Aktualisierung: ${time}${loading ? " · wird aktualisiert" : current ? "" : " · nicht aktuell"}`;
}
