import type { TimetableEntry } from "@/lib/timetable";

function foldTitle(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase("de-DE")
    .replace(/ß/g, "ss")
    .trim();
}

/** Search only stored titles, preserving the original plan and entry IDs. */
export function searchTimetableTitles(
  entries: readonly TimetableEntry[],
  query: string,
): TimetableEntry[] {
  const tokens = foldTitle(query).split(/\s+/).filter(Boolean);
  if (!tokens.length) return [];
  return entries
    .filter((entry) => {
      const title = foldTitle(entry.title);
      return tokens.every((token) => title.includes(token));
    })
    .sort((a, b) => a.day - b.day || a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
}
