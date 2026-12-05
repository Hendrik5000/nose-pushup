const MILLISECONDS_PER_DAY = 86_400_000;

/** Calendar ordinal from local date fields, unaffected by DST-length days. */
export function homeDashboardDayOfYear(date: Date): number {
  const year = date.getFullYear();
  const startOfYear = Date.UTC(year, 0, 0);
  const calendarDate = Date.UTC(year, date.getMonth(), date.getDate());
  return (calendarDate - startOfYear) / MILLISECONDS_PER_DAY;
}
