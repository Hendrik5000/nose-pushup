/** Silvester 2026/27 in Berlin (CET, UTC+01:00). */
export const NEW_YEAR_START = Date.parse("2026-12-31T23:45:00+01:00");
export const NEW_YEAR_MIDNIGHT = Date.parse("2027-01-01T00:00:00+01:00");
export const NEW_YEAR_END = Date.parse("2027-01-02T00:00:00+01:00");

export function newYearEvent(now: number) {
  if (!Number.isFinite(now) || now < NEW_YEAR_START || now >= NEW_YEAR_END) return null;
  if (now >= NEW_YEAR_MIDNIGHT) return { phase: "new-year" as const, countdown: "2027" };
  const seconds = Math.ceil((NEW_YEAR_MIDNIGHT - now) / 1000);
  return {
    phase: "countdown" as const,
    countdown: [Math.floor(seconds / 60), seconds % 60]
      .map((part) => String(part).padStart(2, "0"))
      .join(":"),
  };
}
