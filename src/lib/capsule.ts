import type { CapsuleRow } from "./alo-lists";
import { daysUntil } from "./countdown";

export const CAPSULE_TIMES = [
  ["month", "In einem Monat"],
  ["half", "In sechs Monaten"],
  ["year", "In einem Jahr"],
  ["own", "Eigener Tag"],
] as const;

/** The same day later on; the last of a shorter month when that day does not exist there. */
export function capsuleDate(time: "day" | "month" | "half" | "year", today: string): string {
  const [year, month, day] = today.split("-").map(Number);
  if (time === "day")
    return new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10);
  const later = month - 1 + { month: 1, half: 6, year: 12 }[time];
  const last = new Date(Date.UTC(year, later + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, later, Math.min(day, last))).toISOString().slice(0, 10);
}

export function capsuleState(row: Pick<CapsuleRow, "opens" | "opened">, today: string) {
  if (row.opened) return { id: "opened", text: "Noch einmal lesen" } as const;
  const days = daysUntil(row.opens, today);
  if (days <= 0) return { id: "ready", text: "Jetzt öffnen" } as const;
  return { id: "waiting", text: days === 1 ? "Noch 1 Tag" : `Noch ${days} Tage` } as const;
}
export const readyCapsules = (rows: readonly CapsuleRow[], today: string) =>
  rows.filter((row) => capsuleState(row, today).id === "ready");
