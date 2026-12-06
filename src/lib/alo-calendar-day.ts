/** Return consistent compact German calendar labels for Alo activity charts. */
export function formatAloCalendarDayLabel(date: Date): {
  dayOfMonth: number;
  weekday: string;
} {
  return {
    dayOfMonth: date.getDate(),
    weekday: date.toLocaleDateString("de-DE", { weekday: "short" }).replace(/\.$/, ""),
  };
}
