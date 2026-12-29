import { historyExercise, type HistoryWorkout } from "./workout-history";
import { localDateKey } from "./training-dates";
const groups = new Map([
  ["pushup", ["Brust", "Trizeps", "Schultern"]],
  ["situp", ["Rumpf"]],
  ["squat", ["Oberschenkel", "Gesäß"]],
  ["plank", ["Rumpf", "Schultern"]],
  ["burpee", ["Oberschenkel", "Brust", "Schultern", "Rumpf"]],
]);
export function muscleSessions(rows: readonly HistoryWorkout[]) {
  const counts = new Map<string, number>();
  for (const row of rows) {
    if (!Number.isFinite(row.count) || row.count <= 0) continue;
    for (const name of groups.get(row.exercise_id) ?? [])
      counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1]);
}
export function difference(a: HistoryWorkout, b: HistoryWorkout) {
  if (
    a.id === b.id ||
    a.exercise_id !== b.exercise_id ||
    !historyExercise(a.exercise_id).unit ||
    ![a.count, b.count].every((v) => Number.isFinite(v) && v >= 0)
  )
    return null;
  return b.count - a.count;
}
export function yearSummary(rows: readonly HistoryWorkout[], now: Date) {
  const year = now.getFullYear();
  const days = new Set<string>();
  const months = Array<number>(12).fill(0);
  let sessions = 0;
  for (const row of rows) {
    const date = new Date(row.created_at);
    if (date.getFullYear() !== year || date > now || !Number.isFinite(row.count) || row.count <= 0)
      continue;
    days.add(localDateKey(date));
    months[date.getMonth()]++;
    sessions++;
  }
  return { year, sessions, activeDays: days.size, months };
}
