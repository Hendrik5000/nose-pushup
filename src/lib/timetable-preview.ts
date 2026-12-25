/** Upcoming valid local dates of a weekly timetable draft, not persisted appointments. */
export function upcomingTimetableDates(day: number, start: string, end: string, now: Date): Date[] {
  const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (
    !Number.isInteger(day) ||
    day < 0 ||
    day > 6 ||
    !timePattern.test(start) ||
    !timePattern.test(end) ||
    end <= start ||
    !Number.isFinite(now.getTime())
  ) {
    return [];
  }
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  const offset = (day - ((now.getDay() + 6) % 7) + 7) % 7;
  const dates: Date[] = [];
  for (let week = 0; week < 5 && dates.length < 3; week += 1) {
    // Construct calendar days instead of adding milliseconds across a DST change.
    const noon = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset + week * 7, 12);
    const from = new Date(noon);
    const to = new Date(noon);
    from.setHours(sh, sm, 0, 0);
    to.setHours(eh, em, 0, 0);
    // Do not silently move a non-existent wall-clock time at the DST transition.
    if (
      from.getHours() !== sh ||
      from.getMinutes() !== sm ||
      to.getHours() !== eh ||
      to.getMinutes() !== em ||
      from < now ||
      to <= from
    ) {
      continue;
    }
    dates.push(noon);
  }
  return dates;
}

/** Read-only overlap preview for a weekly draft, excluding its own row only during editing. */
export function timetableDraftConflicts(
  entries: ReadonlyArray<{ id: string; title: string; day: number; start: string; end: string }>,
  day: number,
  start: string,
  end: string,
  excludeId?: string,
) {
  const validTime = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (
    !Number.isInteger(day) ||
    day < 0 ||
    day > 6 ||
    !validTime.test(start) ||
    !validTime.test(end) ||
    end <= start
  ) {
    return [];
  }
  return entries
    .filter(
      (entry) =>
        entry.day === day &&
        entry.id !== excludeId &&
        validTime.test(entry.start) &&
        validTime.test(entry.end) &&
        entry.start < entry.end &&
        entry.start < end &&
        start < entry.end,
    )
    .map((entry) => ({
      id: entry.id,
      title: entry.title,
      overlapStart: entry.start > start ? entry.start : start,
      overlapEnd: entry.end < end ? entry.end : end,
    }))
    .sort((a, b) => a.overlapStart.localeCompare(b.overlapStart) || a.title.localeCompare(b.title));
}
