import { timetableDayIndex, timetableEntriesForDay, type TimetableEntry } from "./timetable";

export type TodayGoal = Readonly<{ reps: number; goal: number; percent: number }>;
export function todayTrainingGoal(reps: number | null, goal: number): TodayGoal | null {
  if (reps === null || !Number.isFinite(reps) || reps < 0 || !Number.isFinite(goal) || goal <= 0)
    return null;
  const count = Math.floor(reps);
  const target = Math.floor(goal);
  if (!target) return null;
  return { reps: count, goal: target, percent: Math.min(100, Math.round((count / target) * 100)) };
}

export function remainingTodayAppointments(entries: TimetableEntry[], now: Date): TimetableEntry[] {
  if (!Number.isFinite(now.getTime())) return [];
  const minute = now.getHours() * 60 + now.getMinutes();
  return timetableEntriesForDay(entries, timetableDayIndex(now)).filter((entry) => {
    const [hour, min] = entry.end.split(":").map(Number);
    return hour * 60 + min > minute;
  });
}
