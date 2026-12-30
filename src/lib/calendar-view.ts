/** Days and places for the calendar's three views. No time zones: only local days and minutes. */
import { calendarDate, calendarWeekDates } from "./alo-calendar";

export type CalendarView = "day" | "week" | "month";
export const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
export const timeOf = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
/** Quarter hours, and never into the next day. */
export const snapMinutes = (minutes: number) =>
  Math.min(23 * 60 + 45, Math.max(0, Math.round(minutes / 15) * 15));

export function shiftDate(date: string, view: CalendarView, by: number): string {
  const [year, month, day] = date.split("-").map(Number);
  if (view !== "month")
    return calendarDate(new Date(year, month - 1, day + by * (view === "week" ? 7 : 1), 12));
  // The 31st moves to the last day of a shorter month instead of skipping it.
  const last = new Date(year, month - 1 + by + 1, 0).getDate();
  return calendarDate(new Date(year, month - 1 + by, Math.min(day, last), 12));
}
/** Whole weeks that hold the month of this date. */
export function monthDates(date: string): string[] {
  const [year, month] = date.split("-").map(Number);
  const days: string[] = [];
  let week = calendarWeekDates(calendarDate(new Date(year, month - 1, 1, 12)));
  const end = calendarDate(new Date(year, month, 0, 12));
  while (week[0] <= end) {
    days.push(...week);
    week = calendarWeekDates(shiftDate(week[0], "week", 1));
  }
  return days;
}
/** Entries that overlap share the width. */
export function placeInDay<T extends { start: number; end: number }>(
  rows: readonly T[],
): (T & { lane: number; lanes: number })[] {
  const placed: (T & { lane: number; lanes: number })[] = [];
  let group: (T & { lane: number; lanes: number })[] = [];
  let until = -1;
  const close = () => {
    const lanes = Math.max(0, ...group.map(({ lane }) => lane)) + 1;
    for (const one of group) one.lanes = lanes;
    placed.push(...group);
    group = [];
  };
  for (const row of [...rows].sort((a, b) => a.start - b.start || b.end - a.end)) {
    if (row.start >= until) close();
    let lane = 0;
    while (group.some((one) => one.lane === lane && one.end > row.start)) lane += 1;
    group.push({ ...row, lane, lanes: 1 });
    until = Math.max(until, row.end);
  }
  close();
  return placed;
}
