/** The columns of one day in `health_entries` with the names people see. */
export const HEALTH_VALUES = [
  ["steps", "Schritte"],
  ["active_kcal", "Aktive Kalorien"],
  ["sleep_min", "Schlaf"],
  ["weight_kg", "Gewicht"],
] as const;

export function healthOrigin(source: string): string {
  if (source === "health_connect") return "Health Connect";
  if (source.startsWith("watch")) return "Uhr";
  if (source === "manual") return "selbst eingetragen";
  return "unbekannt";
}
